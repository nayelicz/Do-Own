#![no_std]
//! Contrato Do-Own: historial verificable de decisiones financieras.
//!
//! El contrato guarda solo huellas (hashes) y contadores, nunca montos ni
//! datos personales. La app (servidor de Do-Own) es la administradora: firma
//! cada llamada en nombre del usuario, que se identifica con su cuenta Stellar.
//!
//! Funciones que usa el frontend:
//!   1. registrar           → al crear la cuenta (onboarding)
//!   2. anclar_registro     → al registrar una decisión
//!   3. reclamar_recompensa → al recibir DOWN por un registro (sin duplicados)
//!   4. completar_leccion   → al terminar la microlección
//!   5. sellar_semana       → en la reflexión semanal
//! Lectura (sin transacción): perfil, recompensa_reclamada, sello.

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, panic_with_error, Address,
    BytesN, Env, String,
};

/// ~30 días en ledgers (5 s por ledger). Se renueva en cada escritura.
const BUMP_AMOUNT: u32 = 518_400;
const BUMP_THRESHOLD: u32 = BUMP_AMOUNT - 17_280;
const MAX_ID_LEN: u32 = 64;
const MAX_REWARD: i128 = 10;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NoRegistrado = 1,
    YaRegistrado = 2,
    RecompensaDuplicada = 3,
    LeccionDuplicada = 4,
    SemanaYaSellada = 5,
    MontoInvalido = 6,
    IdInvalido = 7,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Perfil {
    pub registrado_en: u64,
    pub registros: u32,
    pub ultimo_hash: BytesN<32>,
    pub puntos: i128,
    pub lecciones: u32,
    pub semanas_selladas: u32,
}

#[contracttype]
#[derive(Clone)]
enum Clave {
    Admin,
    Perfil(Address),
    Recompensa(Address, String),
    Leccion(Address, String),
    Sello(Address, String),
}

// ---- Eventos (visibles en stellar.expert) ----

#[contractevent]
pub struct UsuarioRegistrado {
    #[topic]
    pub usuario: Address,
    pub registrado_en: u64,
}

#[contractevent]
pub struct RegistroAnclado {
    #[topic]
    pub usuario: Address,
    pub numero: u32,
    pub hash: BytesN<32>,
}

#[contractevent]
pub struct RecompensaReclamada {
    #[topic]
    pub usuario: Address,
    pub id: String,
    pub monto: i128,
}

#[contractevent]
pub struct LeccionCompletada {
    #[topic]
    pub usuario: Address,
    pub leccion: String,
}

#[contractevent]
pub struct SemanaSellada {
    #[topic]
    pub usuario: Address,
    pub semana: String,
    pub raiz: BytesN<32>,
}

#[contract]
pub struct DoOwn;

fn admin(env: &Env) -> Address {
    env.storage().instance().get(&Clave::Admin).unwrap()
}

fn exigir_admin(env: &Env) {
    admin(env).require_auth();
    env.storage()
        .instance()
        .extend_ttl(BUMP_THRESHOLD, BUMP_AMOUNT);
}

fn validar_id(env: &Env, id: &String) {
    if id.len() == 0 || id.len() > MAX_ID_LEN {
        panic_with_error!(env, Error::IdInvalido);
    }
}

fn leer_perfil(env: &Env, usuario: &Address) -> Perfil {
    env.storage()
        .persistent()
        .get(&Clave::Perfil(usuario.clone()))
        .unwrap_or_else(|| panic_with_error!(env, Error::NoRegistrado))
}

fn guardar_perfil(env: &Env, usuario: &Address, perfil: &Perfil) {
    let clave = Clave::Perfil(usuario.clone());
    env.storage().persistent().set(&clave, perfil);
    env.storage()
        .persistent()
        .extend_ttl(&clave, BUMP_THRESHOLD, BUMP_AMOUNT);
}

fn marcar(env: &Env, clave: &Clave) {
    env.storage().persistent().set(clave, &true);
    env.storage()
        .persistent()
        .extend_ttl(clave, BUMP_THRESHOLD, BUMP_AMOUNT);
}

#[contractimpl]
impl DoOwn {
    /// Se ejecuta una sola vez al desplegar: fija la cuenta administradora.
    pub fn __constructor(env: Env, admin: Address) {
        env.storage().instance().set(&Clave::Admin, &admin);
    }

    /// 1. Da de alta al usuario al crear su cuenta en la app.
    pub fn registrar(env: Env, usuario: Address) -> Perfil {
        exigir_admin(&env);
        if env
            .storage()
            .persistent()
            .has(&Clave::Perfil(usuario.clone()))
        {
            panic_with_error!(&env, Error::YaRegistrado);
        }
        let perfil = Perfil {
            registrado_en: env.ledger().timestamp(),
            registros: 0,
            ultimo_hash: BytesN::from_array(&env, &[0; 32]),
            puntos: 0,
            lecciones: 0,
            semanas_selladas: 0,
        };
        guardar_perfil(&env, &usuario, &perfil);
        UsuarioRegistrado { usuario, registrado_en: perfil.registrado_en }.publish(&env);
        perfil
    }

    /// 2. Ancla la huella (hash) de una decisión registrada. El contenido
    /// queda fuera de la cadena; solo se guarda el hash para verificarlo.
    pub fn anclar_registro(env: Env, usuario: Address, hash: BytesN<32>) -> u32 {
        exigir_admin(&env);
        let mut perfil = leer_perfil(&env, &usuario);
        perfil.registros += 1;
        perfil.ultimo_hash = hash.clone();
        guardar_perfil(&env, &usuario, &perfil);
        RegistroAnclado { usuario, numero: perfil.registros, hash }.publish(&env);
        perfil.registros
    }

    /// 3. Suma puntos por una recompensa. Cada `id` solo se puede cobrar una
    /// vez por usuario (evita pagos dobles).
    pub fn reclamar_recompensa(env: Env, usuario: Address, id: String, monto: i128) -> i128 {
        exigir_admin(&env);
        validar_id(&env, &id);
        if monto <= 0 || monto > MAX_REWARD {
            panic_with_error!(&env, Error::MontoInvalido);
        }
        let clave = Clave::Recompensa(usuario.clone(), id.clone());
        if env.storage().persistent().has(&clave) {
            panic_with_error!(&env, Error::RecompensaDuplicada);
        }
        let mut perfil = leer_perfil(&env, &usuario);
        perfil.puntos += monto;
        marcar(&env, &clave);
        guardar_perfil(&env, &usuario, &perfil);
        RecompensaReclamada { usuario, id, monto }.publish(&env);
        perfil.puntos
    }

    /// 4. Registra que el usuario terminó una microlección (una vez cada una).
    pub fn completar_leccion(env: Env, usuario: Address, leccion: String) -> u32 {
        exigir_admin(&env);
        validar_id(&env, &leccion);
        let clave = Clave::Leccion(usuario.clone(), leccion.clone());
        if env.storage().persistent().has(&clave) {
            panic_with_error!(&env, Error::LeccionDuplicada);
        }
        let mut perfil = leer_perfil(&env, &usuario);
        perfil.lecciones += 1;
        marcar(&env, &clave);
        guardar_perfil(&env, &usuario, &perfil);
        LeccionCompletada { usuario, leccion }.publish(&env);
        perfil.lecciones
    }

    /// 5. Sella la semana con la raíz Merkle de sus registros. Una semana
    /// sellada no se puede cambiar: es la prueba de que el historial no se alteró.
    pub fn sellar_semana(env: Env, usuario: Address, semana: String, raiz: BytesN<32>) -> u32 {
        exigir_admin(&env);
        validar_id(&env, &semana);
        let clave = Clave::Sello(usuario.clone(), semana.clone());
        if env.storage().persistent().has(&clave) {
            panic_with_error!(&env, Error::SemanaYaSellada);
        }
        let mut perfil = leer_perfil(&env, &usuario);
        perfil.semanas_selladas += 1;
        env.storage().persistent().set(&clave, &raiz);
        env.storage()
            .persistent()
            .extend_ttl(&clave, BUMP_THRESHOLD, BUMP_AMOUNT);
        guardar_perfil(&env, &usuario, &perfil);
        SemanaSellada { usuario, semana, raiz }.publish(&env);
        perfil.semanas_selladas
    }

    // ---- Lectura (no generan transacción) ----

    pub fn perfil(env: Env, usuario: Address) -> Option<Perfil> {
        env.storage().persistent().get(&Clave::Perfil(usuario))
    }

    pub fn recompensa_reclamada(env: Env, usuario: Address, id: String) -> bool {
        env.storage()
            .persistent()
            .has(&Clave::Recompensa(usuario, id))
    }

    pub fn sello(env: Env, usuario: Address, semana: String) -> Option<BytesN<32>> {
        env.storage().persistent().get(&Clave::Sello(usuario, semana))
    }

    pub fn admin(env: Env) -> Address {
        admin(&env)
    }
}

#[cfg(test)]
mod test;
