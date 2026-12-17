-- Datos para las capturas del manual del capturador, edición HEMCO (con SAP): equipos
-- reales de HEMCO (Scooptram ST1030, Simba S7D, Boomer 282, Boltec S) y las familias de
-- la migración 016. Uso: SEMILLA=semilla_manual_hemco.sql MANUAL_UNIDAD=HEM tests/e2e.sh manual_capturador.mjs
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'admin@prueba', '{"nombre":"Samuel Zapata"}'),
  ('00000000-0000-0000-0000-00000000000f', 'planeador.martha@grupodimelco.com', '{"nombre":"Planeador Martha 850"}');
update perfiles set rol = 'admin', activo = true where correo = 'admin@prueba';
update perfiles set activo = true, unidad_id = (select id from unidades where sigla = 'HEM')
 where correo = 'planeador.martha@grupodimelco.com';

insert into equipos (unidad_id, cod_interno, modelo, marca, familia_id, flota)
select u.id, v.cod, v.modelo, 'EPIROC', f.id, f.nombre
from unidades u,
     (values ('Scooptram #2', 'Scooptram ST1030', 'Scooptram ST1030'),
             ('Scooptram #5', 'Scooptram ST1030', 'Scooptram ST1030'),
             ('Simba #2', 'Simba S7 D', 'Simba S7D'),
             ('Boomer #3', 'Boomer 282', 'Boomer 282'),
             ('Boltec #1', 'Boltec S', 'Boltec S')) v(cod, modelo, familia)
join familias f on f.nombre = v.familia
where u.sigla = 'HEM';

-- Backlogs de contexto (los mueve el admin con la función real).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a"}', false);
insert into backlogs (id, equipo_id, sistema_id, descripcion, origen, prioridad, tipo_pedido, componente, fecha_deteccion, reportado_por, aprobado_por, justificacion)
select v.id::uuid, e.id, s.id, v.descr, v.origen, v.pri, v.tipo, v.comp, current_date - v.dias, 'Operador turno A', 'Supervisor de mina', v.just
from (values
  ('60000000-0000-0000-0000-000000000001', 'Boltec #1', 'Sistema de resina', 'Reacondicionamiento del sistema de inyección de resina', 'Inspección', 'P3', 'Normal', 'Bomba de resina', 20, 'La bomba no entrega el caudal; los pernos quedan mal anclados'),
  ('60000000-0000-0000-0000-000000000002', 'Simba #2', 'Sistema eléctrico', 'Reparar luz de trabajo del brazo', 'Operador', 'P4', 'Normal', 'Luz de trabajo del brazo', 1, null),
  ('60000000-0000-0000-0000-000000000003', 'Boomer #3', 'Unidad de avance', 'Cambio de mangueras de la viga de avance', 'PM', 'P3', 'Normal', 'Mangueras de la viga', 6, null),
  ('60000000-0000-0000-0000-000000000004', 'Scooptram #2', 'Tren de potencia', 'Revisar temperatura alta del convertidor', 'Falla', 'P2', 'Urgente', 'Convertidor de par', 2, null)
) v(id, equipo, sistema, descr, origen, pri, tipo, comp, dias, just)
join equipos e on e.cod_interno = v.equipo
join sistemas s on s.nombre = v.sistema
order by v.id;

insert into backlog_hh (backlog_id, especialidad_id, tipo, personas, horas)
select v.b::uuid, e.id, 'estimada', v.p, v.h
from (values ('60000000-0000-0000-0000-000000000001', 'Mecánico', 2, 6),
             ('60000000-0000-0000-0000-000000000002', 'Eléctrico', 1, 2),
             ('60000000-0000-0000-0000-000000000003', 'Mecánico', 2, 4),
             ('60000000-0000-0000-0000-000000000004', 'Mecánico', 1, 4),
             ('60000000-0000-0000-0000-000000000004', 'Electromecánico', 1, 2)) v(b, n, p, h)
join especialidades e on e.nombre = v.n;

-- Las OT SAP de la semilla son números de ejemplo.
select cambiar_estado_backlog('60000000-0000-0000-0000-000000000003', 'En planificación');
select cambiar_estado_backlog('60000000-0000-0000-0000-000000000003', 'Listo para programar');
select cambiar_estado_backlog('60000000-0000-0000-0000-000000000003', 'Programado',
  jsonb_build_object('fecha_programada', current_date + 1, 'ot_sap', '4500412'));
select cambiar_estado_backlog('60000000-0000-0000-0000-000000000004', 'En planificación');
select set_config('request.jwt.claims', '', false);

-- Capacidad de HEMCO (Mecánico la carga el capturador en la pantalla).
insert into capacidad_taller (unidad_id, especialidad_id, hh_semana, vigente_desde)
select u.id, e.id, v.hh, current_date - 30
from unidades u, (values ('Mecánico', 40), ('Eléctrico', 20), ('Electromecánico', 20)) v(esp, hh)
join especialidades e on e.nombre = v.esp
where u.sigla = 'HEM';
