#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{testutils::Address as _, Address, BytesN, Env, String};

fn setup() -> (Env, DoOwnClient<'static>, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let id = env.register(DoOwn, (admin.clone(),));
    let client = DoOwnClient::new(&env, &id);
    (env, client, admin)
}

#[test]
fn flujo_completo() {
    let (env, c, admin) = setup();
    let u = Address::generate(&env);
    let h = BytesN::from_array(&env, &[7; 32]);

    c.registrar(&u);
    assert_eq!(c.anclar_registro(&u, &h), 1);
    assert_eq!(c.reclamar_recompensa(&u, &String::from_str(&env, "rec-1"), &1), 1);
    assert_eq!(c.completar_leccion(&u, &String::from_str(&env, "antojo-v1")), 1);
    let semana = String::from_str(&env, "2026-W48");
    assert_eq!(c.sellar_semana(&u, &semana, &h), 1);

    let p = c.perfil(&u).unwrap();
    assert_eq!(p.registros, 1);
    assert_eq!(p.ultimo_hash, h);
    assert_eq!(p.puntos, 1);
    assert_eq!(p.lecciones, 1);
    assert_eq!(p.semanas_selladas, 1);
    assert_eq!(c.sello(&u, &semana), Some(h));
    assert!(c.recompensa_reclamada(&u, &String::from_str(&env, "rec-1")));
    assert_eq!(c.admin(), admin);
}

#[test]
fn no_permite_duplicados() {
    let (env, c, _) = setup();
    let u = Address::generate(&env);
    let h = BytesN::from_array(&env, &[1; 32]);
    c.registrar(&u);

    assert_eq!(c.try_registrar(&u), Err(Ok(Error::YaRegistrado.into())));
    let id = String::from_str(&env, "rec-1");
    c.reclamar_recompensa(&u, &id, &1);
    assert_eq!(
        c.try_reclamar_recompensa(&u, &id, &1),
        Err(Ok(Error::RecompensaDuplicada.into()))
    );
    let l = String::from_str(&env, "antojo-v1");
    c.completar_leccion(&u, &l);
    assert_eq!(c.try_completar_leccion(&u, &l), Err(Ok(Error::LeccionDuplicada.into())));
    let s = String::from_str(&env, "2026-W48");
    c.sellar_semana(&u, &s, &h);
    assert_eq!(c.try_sellar_semana(&u, &s, &h), Err(Ok(Error::SemanaYaSellada.into())));
}

#[test]
fn valida_entradas() {
    let (env, c, _) = setup();
    let u = Address::generate(&env);
    let h = BytesN::from_array(&env, &[1; 32]);
    assert_eq!(c.try_anclar_registro(&u, &h), Err(Ok(Error::NoRegistrado.into())));
    c.registrar(&u);
    let id = String::from_str(&env, "rec-2");
    assert_eq!(c.try_reclamar_recompensa(&u, &id, &0), Err(Ok(Error::MontoInvalido.into())));
    assert_eq!(c.try_reclamar_recompensa(&u, &id, &11), Err(Ok(Error::MontoInvalido.into())));
    assert_eq!(
        c.try_reclamar_recompensa(&u, &String::from_str(&env, ""), &1),
        Err(Ok(Error::IdInvalido.into()))
    );
}

#[test]
#[should_panic]
fn exige_firma_del_admin() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let id = env.register(DoOwn, (admin,));
    let c = DoOwnClient::new(&env, &id);
    c.registrar(&Address::generate(&env));
}
