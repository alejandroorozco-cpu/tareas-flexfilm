-- MOTOR DE ASIGNACIÓN POR BLOQUES (UBICACIONES COMPLETAS)
-- Ejecutar en Supabase SQL Editor
WITH ubicaciones_pendientes AS (
    SELECT DISTINCT s.locator, s.organization_code
    FROM stock_almacen s
    JOIN tareas_inventario t ON t.item_code = s.code AND t.locator_sugerido = s.locator
    WHERE t.estado = 'PENDIENTE' AND s.locator IS NOT NULL
),
responsables_por_zona AS (
    SELECT up.locator, up.organization_code, p.usuario_id, p.nombre,
           ROW_NUMBER() OVER (PARTITION BY up.locator ORDER BY p.prioridad) as rn
    FROM ubicaciones_pendientes up
    CROSS JOIN LATERAL (
        SELECT * FROM motor_stock_personas p
        WHERE p.activo AND EXISTS (SELECT 1 FROM unnest(p.zonas) z WHERE upper(trim(z)) = fn_zona_motor_stock(up.locator))
    ) p
),
asignacion_maestra AS (
    SELECT locator, organization_code, usuario_id FROM responsables_por_zona WHERE rn = 1
)
UPDATE tareas_inventario t
SET usuario_id = am.usuario_id, creado_por = 'motor-bloques-v1'
FROM asignacion_maestra am
WHERE t.locator_sugerido = am.locator AND t.estado = 'PENDIENTE'
AND (t.usuario_id IS NULL OR t.usuario_id <> am.usuario_id);
