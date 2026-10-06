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

