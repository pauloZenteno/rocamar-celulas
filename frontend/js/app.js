// Configuración de la API
const API_URL = 'http://localhost:3000/api';

// Selección de Elementos del DOM
const loginContainer = document.getElementById('login-container');
const dashboardContainer = document.getElementById('dashboard-container');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const userNameSpan = document.getElementById('user-name');
const userAvatar = document.getElementById('user-avatar');
const logoutBtn = document.getElementById('logout-btn');
const celulasGrid = document.getElementById('celulas-grid');
const searchInput = document.getElementById('search-input'); // Buscador

// Elementos del Modal Nueva Célula
const modalCelula = document.getElementById('modal-celula');
const openModalBtn = document.getElementById('open-modal-btn');
const closeModalBtn = document.getElementById('close-modal-btn');
const cancelModalBtn = document.getElementById('cancel-modal-btn');
const formNuevaCelula = document.getElementById('form-nueva-celula');
const auxiliarSelect = document.getElementById('auxiliar-select');

// Elementos del Modal Agregar Reunión
const modalAgregarReunion = document.getElementById('modal-agregar-reunion');
const formAgregarReunion = document.getElementById('form-agregar-reunion');
const closeAgregarBtn = document.getElementById('close-agregar-btn');
const cancelAgregarBtn = document.getElementById('cancel-agregar-btn');
let celulaActivaParaAgregar = null;

// Elementos del Modal Historial
const modalHistorial = document.getElementById('modal-historial');
const closeHistorialBtn = document.getElementById('close-historial-btn');
const listaReuniones = document.getElementById('lista-reuniones');
const historialVacio = document.getElementById('historial-vacio');
let celulaActivaHistorial = null;

// Variables Globales
let todasLasCelulas = [];

// 1. Verificación inicial al cargar la página
document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('token');
    const nombre = localStorage.getItem('nombre');
    
    if (token && nombre) {
        mostrarDashboard(nombre);
    }
});

// 2. Lógica de Inicio de Sesión
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const usuario = document.getElementById('usuario').value;
    const password = document.getElementById('password').value;

    try {
        const response = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usuario, password })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'Error al iniciar sesión');
        }

        const nombreCompleto = `${data.nombre} ${data.apellido}`;
        
        localStorage.setItem('token', data.token);
        localStorage.setItem('nombre', nombreCompleto);
        
        loginForm.reset();
        mostrarDashboard(nombreCompleto);

    } catch (error) {
        loginError.textContent = error.message;
    }
});

// 3. Lógica para Cerrar Sesión
logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('nombre');
    dashboardContainer.classList.add('hidden');
    loginContainer.classList.remove('hidden');
});

// 4. Cambiar la vista y cargar las células
function mostrarDashboard(nombre) {
    loginContainer.classList.add('hidden');
    dashboardContainer.classList.remove('hidden');
    
    userNameSpan.textContent = nombre;
    if (userAvatar) {
        const partes = nombre.split(' ');
        const iniciales = partes.length > 1 
            ? (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase()
            : partes[0].substring(0, 2).toUpperCase();
        userAvatar.textContent = iniciales;
    }

    loginError.textContent = '';
    cargarCelulas();
}

// 5. Obtener las células desde PostgreSQL
async function cargarCelulas() {
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/dashboard/celulas`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            if(response.status === 401 || response.status === 403) logoutBtn.click(); 
            throw new Error('Error al cargar la información');
        }

        todasLasCelulas = await response.json();
        
        // Aplicar el filtro de búsqueda si hay texto escrito
        filtrarYRenderizar();
    } catch (error) {
        console.error(error);
    }
}

// Lógica de Búsqueda
searchInput.addEventListener('input', filtrarYRenderizar);

function filtrarYRenderizar() {
    const termino = searchInput.value.toLowerCase();
    const filtradas = todasLasCelulas.filter(c => 
        c.nombre.toLowerCase().includes(termino) || 
        c.apellido.toLowerCase().includes(termino) ||
        c.periodo_formacion.toLowerCase().includes(termino)
    );
    renderizarTarjetas(filtradas);
}

// 6. Dibujar las tarjetas (UX actualizado con botones limpios)
function renderizarTarjetas(celulas) {
    celulasGrid.innerHTML = '';

    celulas.forEach(celula => {
        const card = document.createElement('div');
        card.className = 'card';
        const porcentajeBarra = (celula.avance / 5) * 100;

        card.innerHTML = `
            <div>
                <div class="card-header">
                    <div class="auxiliar-info">
                        <h3>${celula.nombre} ${celula.apellido}</h3>
                        <span class="badge-periodo">${celula.periodo_formacion}</span>
                    </div>
                </div>
                <div class="stats-row">
                    <div class="stat-item">
                        <span class="label">Reuniones</span>
                        <span class="value">${celula.total_reuniones}</span>
                    </div>
                    <div class="stat-item premios">
                        <span class="label">Premios</span>
                        <span class="value">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path><path d="M4 22h16"></path><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path></svg>
                            ${celula.premios}
                        </span>
                    </div>
                </div>
                <div class="progress-track">
                    <div class="progress-fill" style="width: ${porcentajeBarra}%"></div>
                </div>
            </div>
            <div class="action-area">
                <button class="btn-card secondary" onclick="abrirHistorial(${celula.celula_id})">Ver Historial</button>
                <button class="btn-card primary" onclick="abrirModalAgregar(${celula.celula_id})">+ Reunión</button>
            </div>
        `;
        celulasGrid.appendChild(card);
    });
}

// ----------------------------------------------------
// LÓGICA DEL MODAL PARA AGREGAR REUNIÓN (NUEVO UX)
// ----------------------------------------------------

window.abrirModalAgregar = function(celulaId) {
    celulaActivaParaAgregar = celulaId;
    modalAgregarReunion.classList.remove('hidden');
    formAgregarReunion.reset();
    
    // Sugerir la fecha de hoy por defecto
    const hoy = new Date().toISOString().split('T')[0];
    document.getElementById('fecha-nueva-reunion').value = hoy;
}

function cerrarModalAgregar() {
    modalAgregarReunion.classList.add('hidden');
}

closeAgregarBtn.addEventListener('click', cerrarModalAgregar);
cancelAgregarBtn.addEventListener('click', cerrarModalAgregar);

formAgregarReunion.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fecha = document.getElementById('fecha-nueva-reunion').value;
    const token = localStorage.getItem('token');

    try {
        const response = await fetch(`${API_URL}/dashboard/reuniones`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
            body: JSON.stringify({ celula_id: celulaActivaParaAgregar, fecha })
        });
        if (!response.ok) throw new Error('Error al registrar');
        cerrarModalAgregar();
        cargarCelulas(); 
    } catch (error) {
        alert(error.message);
    }
});

// ----------------------------------------------------
// LÓGICA DEL MODAL PARA NUEVA CÉLULA
// ----------------------------------------------------

function cerrarModal() {
    modalCelula.classList.add('hidden');
    formNuevaCelula.reset();
}

closeModalBtn.addEventListener('click', cerrarModal);
cancelModalBtn.addEventListener('click', cerrarModal);

openModalBtn.addEventListener('click', async () => {
    modalCelula.classList.remove('hidden');
    const token = localStorage.getItem('token');
    
    try {
        const response = await fetch(`${API_URL}/dashboard/auxiliares`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!response.ok) throw new Error('Error al cargar lista de auxiliares');
        
        const auxiliares = await response.json();
        
        auxiliarSelect.innerHTML = '<option value="">Selecciona un auxiliar...</option>';
        auxiliares.forEach(aux => {
            auxiliarSelect.innerHTML += `<option value="${aux.id}">${aux.nombre} ${aux.apellido}</option>`;
        });

    } catch (error) {
        alert(error.message);
    }
});

formNuevaCelula.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const auxiliar_id = auxiliarSelect.value;
    const periodo_formacion = document.getElementById('periodo-input').value;
    const fecha = document.getElementById('fecha-inicial-input').value;
    const token = localStorage.getItem('token');

    try {
        const response = await fetch(`${API_URL}/dashboard/celulas`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ auxiliar_id, periodo_formacion, fecha })
        });

        if (!response.ok) throw new Error('Error al crear la célula');
        
        cerrarModal();
        cargarCelulas(); 
        
    } catch (error) {
        alert(error.message);
    }
});

// ----------------------------------------------------
// LÓGICA DEL MODAL DE HISTORIAL
// ----------------------------------------------------

closeHistorialBtn.addEventListener('click', () => {
    modalHistorial.classList.add('hidden');
});

window.abrirHistorial = async function(celulaId) {
    celulaActivaHistorial = celulaId;
    modalHistorial.classList.remove('hidden');
    listaReuniones.innerHTML = '';
    historialVacio.classList.add('hidden');
    const token = localStorage.getItem('token');

    try {
        const response = await fetch(`${API_URL}/dashboard/celulas/${celulaId}/reuniones`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const reuniones = await response.json();

        if (reuniones.length === 0) {
            historialVacio.classList.remove('hidden');
            return;
        }

        reuniones.forEach(reu => {
            const fechaObj = new Date(reu.fecha);
            const fechaFormateada = fechaObj.toLocaleDateString('es-MX', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
            
            const li = document.createElement('li');
            li.className = 'timeline-item';
            li.innerHTML = `
                <span class="timeline-date">${fechaFormateada}</span>
                <button class="btn-delete" onclick="eliminarReunion(${reu.id})">Eliminar</button>
            `;
            listaReuniones.appendChild(li);
        });
    } catch (error) {
        console.error('Error al cargar historial', error);
    }
}

window.eliminarReunion = async function(reunionId) {
    if (!confirm('¿Estás seguro de eliminar esta reunión?')) return;
    
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/dashboard/reuniones/${reunionId}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!response.ok) throw new Error('Error al eliminar');
        
        abrirHistorial(celulaActivaHistorial);
        cargarCelulas();
    } catch (error) {
        alert(error.message);
    }
}