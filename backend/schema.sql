CREATE TABLE auxiliares (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL,
    apellido VARCHAR(100) NOT NULL,
    usuario VARCHAR(50) UNIQUE,
    password_hash VARCHAR(255), 
    es_super_admin BOOLEAN DEFAULT FALSE
);

CREATE TABLE celulas (
    id SERIAL PRIMARY KEY,
    auxiliar_id INT REFERENCES auxiliares(id),
    periodo_formacion VARCHAR(20) NOT NULL
);

CREATE TABLE reuniones (
    id SERIAL PRIMARY KEY,
    celula_id INT REFERENCES celulas(id),
    fecha DATE NOT NULL
);

-- Inserta el usuario administrador inicial
INSERT INTO auxiliares (nombre, apellido, usuario, password_hash, es_super_admin) 
VALUES ('Paulo', 'Zenteno', 'jefe_celulas', 'hash_pendiente', TRUE);

-- 1. Tabla de Productos (Catálogo e Inventario)
CREATE TABLE productos (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(255) NOT NULL,
    talla_color VARCHAR(100), -- Ej: "Playera Azul - L", "Taza Blanca"
    precio_actual DECIMAL(10, 2) NOT NULL,
    stock_disponible INTEGER DEFAULT 0,
    fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabla de Flujo de Caja (Transacciones Generales de la Mesa)
CREATE TABLE flujo_caja (
    id SERIAL PRIMARY KEY,
    tipo_transaccion VARCHAR(50) NOT NULL, -- Valores esperados: 'venta_merch', 'gasto_evento', 'donacion', 'compra_stock'
    monto DECIMAL(10, 2) NOT NULL,
    metodo_pago VARCHAR(50), -- Valores esperados: 'efectivo', 'transferencia', 'tarjeta'
    descripcion TEXT, -- Detalles extra (Ej. "Donación familia Pérez" o "Pago DJ Retiro")
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Detalles de Venta (Conexión entre el flujo de caja y tu mercancía)
CREATE TABLE detalles_venta (
    id SERIAL PRIMARY KEY,
    transaccion_id INTEGER REFERENCES flujo_caja(id) ON DELETE CASCADE,
    producto_id INTEGER REFERENCES productos(id) ON DELETE SET NULL,
    cantidad INTEGER NOT NULL,
    -- Es crucial guardar el precio unitario histórico, porque si subes el precio 
    -- de la playera en 2027, tus ventas del 2026 no deben verse afectadas.
    precio_unitario DECIMAL(10, 2) NOT NULL 
);

-- 1. Alterar tabla PRODUCTOS (Agregamos Tipo y Costo actual)
ALTER TABLE productos ADD COLUMN tipo VARCHAR(50) DEFAULT 'Playera';
ALTER TABLE productos ADD COLUMN precio_compra DECIMAL(10, 2) DEFAULT 0.00;

-- 2. Alterar tabla DETALLES_VENTA (Guardamos el Costo Histórico)
ALTER TABLE detalles_venta ADD COLUMN costo_unitario DECIMAL(10, 2) DEFAULT 0.00;

ALTER TABLE detalles_venta ADD COLUMN notas_detalle TEXT;
