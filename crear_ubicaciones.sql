-- ============================================================
-- TERROUGE — Script SQL para habilitar Ubicaciones en Supabase
-- ============================================================
-- Pasos para aplicar:
-- 1. Entrá a tu panel de Supabase: https://supabase.com/dashboard
-- 2. Seleccioná tu proyecto
-- 3. Hacé clic en "SQL Editor" en el menú lateral izquierdo
-- 4. Creá una nueva consulta ("New query")
-- 5. Copiá y pegá TODO este archivo
-- 6. Hacé clic en "Run" (o presiona Ctrl+Enter)
-- ============================================================

-- 1. Tabla de ubicaciones (Casona, La Unidad, etc.)
CREATE TABLE IF NOT EXISTS ubicaciones (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    nombre TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabla de stock por ubicación (producto × ubicación)
CREATE TABLE IF NOT EXISTS stock_ubicacion (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    producto_id UUID NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
    ubicacion_id UUID NOT NULL REFERENCES ubicaciones(id) ON DELETE CASCADE,
    cantidad INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(producto_id, ubicacion_id)
);

-- 3. Columnas en ventas y producción
ALTER TABLE ventas ADD COLUMN IF NOT EXISTS ubicacion_id UUID REFERENCES ubicaciones(id) ON DELETE SET NULL;
ALTER TABLE produccion ADD COLUMN IF NOT EXISTS ubicacion_id UUID REFERENCES ubicaciones(id) ON DELETE SET NULL;

-- 4. Índices para rendimiento
CREATE INDEX IF NOT EXISTS idx_ubicaciones_user ON ubicaciones(user_id);
CREATE INDEX IF NOT EXISTS idx_stock_ubicacion_user ON stock_ubicacion(user_id);
CREATE INDEX IF NOT EXISTS idx_stock_ubicacion_producto ON stock_ubicacion(producto_id);
CREATE INDEX IF NOT EXISTS idx_stock_ubicacion_ubicacion ON stock_ubicacion(ubicacion_id);
CREATE INDEX IF NOT EXISTS idx_ventas_ubicacion ON ventas(ubicacion_id);
CREATE INDEX IF NOT EXISTS idx_produccion_ubicacion ON produccion(ubicacion_id);

-- 5. Seguridad RLS
ALTER TABLE ubicaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_ubicacion ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ubicaciones' AND policyname = 'Usuarios ven sus ubicaciones') THEN
        CREATE POLICY "Usuarios ven sus ubicaciones" ON ubicaciones FOR SELECT USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ubicaciones' AND policyname = 'Usuarios crean sus ubicaciones') THEN
        CREATE POLICY "Usuarios crean sus ubicaciones" ON ubicaciones FOR INSERT WITH CHECK (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ubicaciones' AND policyname = 'Usuarios editan sus ubicaciones') THEN
        CREATE POLICY "Usuarios editan sus ubicaciones" ON ubicaciones FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ubicaciones' AND policyname = 'Usuarios borran sus ubicaciones') THEN
        CREATE POLICY "Usuarios borran sus ubicaciones" ON ubicaciones FOR DELETE USING (auth.uid() = user_id);
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'stock_ubicacion' AND policyname = 'Usuarios ven su stock por ubicación') THEN
        CREATE POLICY "Usuarios ven su stock por ubicación" ON stock_ubicacion FOR SELECT USING (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'stock_ubicacion' AND policyname = 'Usuarios crean su stock por ubicación') THEN
        CREATE POLICY "Usuarios crean su stock por ubicación" ON stock_ubicacion FOR INSERT WITH CHECK (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'stock_ubicacion' AND policyname = 'Usuarios editan su stock por ubicación') THEN
        CREATE POLICY "Usuarios editan su stock por ubicación" ON stock_ubicacion FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'stock_ubicacion' AND policyname = 'Usuarios borran su stock por ubicación') THEN
        CREATE POLICY "Usuarios borran su stock por ubicación" ON stock_ubicacion FOR DELETE USING (auth.uid() = user_id);
    END IF;
END $$;

-- 6. Permisos para usuarios autenticados
GRANT SELECT, INSERT, UPDATE, DELETE ON ubicaciones TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON stock_ubicacion TO authenticated;

-- 7. Triggers de actualización temporal
DROP TRIGGER IF EXISTS set_updated_at_ubicaciones ON ubicaciones;
CREATE TRIGGER set_updated_at_ubicaciones
    BEFORE UPDATE ON ubicaciones
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS set_updated_at_stock_ubicacion ON stock_ubicacion;
CREATE TRIGGER set_updated_at_stock_ubicacion
    BEFORE UPDATE ON stock_ubicacion
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- 8. Trigger para descontar stock por ubicación al registrar venta
CREATE OR REPLACE FUNCTION descontar_stock_ubicacion_venta()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.anulada = FALSE AND NEW.ubicacion_id IS NOT NULL THEN
        INSERT INTO stock_ubicacion (user_id, producto_id, ubicacion_id, cantidad)
        VALUES (NEW.user_id, NEW.producto_id, NEW.ubicacion_id, -NEW.cantidad)
        ON CONFLICT (producto_id, ubicacion_id)
        DO UPDATE SET cantidad = stock_ubicacion.cantidad - NEW.cantidad;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_descontar_stock_ubicacion_venta ON ventas;
CREATE TRIGGER trigger_descontar_stock_ubicacion_venta
    AFTER INSERT ON ventas
    FOR EACH ROW EXECUTE FUNCTION descontar_stock_ubicacion_venta();

-- 9. Trigger para ajustar stock por ubicación al editar/anular venta
CREATE OR REPLACE FUNCTION ajustar_stock_ubicacion_venta_update()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.anulada = FALSE AND NEW.anulada = TRUE AND OLD.ubicacion_id IS NOT NULL THEN
        INSERT INTO stock_ubicacion (user_id, producto_id, ubicacion_id, cantidad)
        VALUES (OLD.user_id, OLD.producto_id, OLD.ubicacion_id, OLD.cantidad)
        ON CONFLICT (producto_id, ubicacion_id)
        DO UPDATE SET cantidad = stock_ubicacion.cantidad + OLD.cantidad;
    ELSIF OLD.anulada = TRUE AND NEW.anulada = FALSE AND NEW.ubicacion_id IS NOT NULL THEN
        INSERT INTO stock_ubicacion (user_id, producto_id, ubicacion_id, cantidad)
        VALUES (NEW.user_id, NEW.producto_id, NEW.ubicacion_id, -NEW.cantidad)
        ON CONFLICT (producto_id, ubicacion_id)
        DO UPDATE SET cantidad = stock_ubicacion.cantidad - NEW.cantidad;
    ELSIF OLD.anulada = FALSE AND NEW.anulada = FALSE THEN
        IF OLD.ubicacion_id IS NOT NULL THEN
            INSERT INTO stock_ubicacion (user_id, producto_id, ubicacion_id, cantidad)
            VALUES (OLD.user_id, OLD.producto_id, OLD.ubicacion_id, OLD.cantidad)
            ON CONFLICT (producto_id, ubicacion_id)
            DO UPDATE SET cantidad = stock_ubicacion.cantidad + OLD.cantidad;
        END IF;
        IF NEW.ubicacion_id IS NOT NULL THEN
            INSERT INTO stock_ubicacion (user_id, producto_id, ubicacion_id, cantidad)
            VALUES (NEW.user_id, NEW.producto_id, NEW.ubicacion_id, -NEW.cantidad)
            ON CONFLICT (producto_id, ubicacion_id)
            DO UPDATE SET cantidad = stock_ubicacion.cantidad - NEW.cantidad;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_ajustar_stock_ubicacion_venta ON ventas;
CREATE TRIGGER trigger_ajustar_stock_ubicacion_venta
    AFTER UPDATE ON ventas
    FOR EACH ROW EXECUTE FUNCTION ajustar_stock_ubicacion_venta_update();

-- 10. Trigger para sumar stock por ubicación al registrar producción
CREATE OR REPLACE FUNCTION sumar_stock_ubicacion_produccion()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.ubicacion_id IS NOT NULL THEN
        INSERT INTO stock_ubicacion (user_id, producto_id, ubicacion_id, cantidad)
        VALUES (NEW.user_id, NEW.producto_id, NEW.ubicacion_id, NEW.cantidad)
        ON CONFLICT (producto_id, ubicacion_id)
        DO UPDATE SET cantidad = stock_ubicacion.cantidad + NEW.cantidad;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_sumar_stock_ubicacion_produccion ON produccion;
CREATE TRIGGER trigger_sumar_stock_ubicacion_produccion
    AFTER INSERT ON produccion
    FOR EACH ROW EXECUTE FUNCTION sumar_stock_ubicacion_produccion();

-- 11. Trigger para revertir stock por ubicación al borrar producción
CREATE OR REPLACE FUNCTION revertir_stock_ubicacion_produccion()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.ubicacion_id IS NOT NULL THEN
        UPDATE stock_ubicacion
        SET cantidad = GREATEST(0, cantidad - OLD.cantidad)
        WHERE producto_id = OLD.producto_id
          AND ubicacion_id = OLD.ubicacion_id;
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_revertir_stock_ubicacion_produccion ON produccion;
CREATE TRIGGER trigger_revertir_stock_ubicacion_produccion
    AFTER DELETE ON produccion
    FOR EACH ROW EXECUTE FUNCTION revertir_stock_ubicacion_produccion();
