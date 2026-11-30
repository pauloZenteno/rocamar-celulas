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

// Filtros y Orden
const searchInput = document.getElementById('search-input'); 
const filterAuxiliar = document.getElementById('filter-auxiliar');
const filterPeriodo = document.getElementById('filter-periodo');
const sortSelect = document.getElementById('sort-select');

// Modales
const modalCelula = document.getElementById('modal-celula');
const openModalBtn = document.getElementById('open-modal-btn');
const closeModalBtn = document.getElementById('close-modal-btn');
const cancelModalBtn = document.getElementById('cancel-modal-btn');
const formNuevaCelula = document.getElementById('form-nueva-celula');
const auxiliarSelect = document.getElementById('auxiliar-select');

const modalAgregarReunion = document.getElementById('modal-agregar-reunion');
const formAgregarReunion = document.getElementById('form-agregar-reunion');
const closeAgregarBtn = document.getElementById('close-agregar-btn');
const cancelAgregarBtn = document.getElementById('cancel-agregar-btn');

const modalHistorial = document.getElementById('modal-historial');
const closeHistorialBtn = document.getElementById('close-historial-btn');
const listaReuniones = document.getElementById('lista-reuniones');
const historialVacio = document.getElementById('historial-vacio');

// Variables Globales
let todasLasCelulas = [];
let celulaActivaParaAgregar = null;
let celulaActivaHistorial = null;

// =================================================================
// 0. CONFIGURACIÓN DEL MODO OSCURO (Dark Mode & Logo Switch)
// =================================================================
const themeCheckbox = document.getElementById('theme-checkbox');
const currentTheme = localStorage.getItem('theme') || 'light';
const sidebarLogo = document.querySelector('.sidebar-logo');

if (currentTheme === 'dark') {
    document.body.setAttribute('data-theme', 'dark');
    if (themeCheckbox) themeCheckbox.checked = true;
    if (sidebarLogo) sidebarLogo.src = 'img/Rocamar_Blanco.png'; // Usando el PNG
}

if (themeCheckbox) {
    themeCheckbox.addEventListener('change', (e) => {
        if (e.target.checked) {
            document.body.setAttribute('data-theme', 'dark');
            localStorage.setItem('theme', 'dark');
            if (sidebarLogo) sidebarLogo.src = 'img/Rocamar_Blanco.png'; // Cambia al PNG
        } else {
            document.body.setAttribute('data-theme', 'light');
            localStorage.setItem('theme', 'light');
            if (sidebarLogo) sidebarLogo.src = 'img/RocamarLogo.png'; // Regresa al PNG
        }
    });
}

// ----------------------------------------------------
// 1. Inicialización de la App
// ----------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
    // Generador dinámico de años
    const anioSelect = document.getElementById('anio-select');
    if(anioSelect) {
        for (let i = 2015; i <= 2035; i++) {
            anioSelect.innerHTML += `<option value="${i}">${i}</option>`;
        }
    }

    const token = localStorage.getItem('token');
    const nombre = localStorage.getItem('nombre');
    
    if (token && nombre) mostrarDashboard(nombre);
});

// ----------------------------------------------------
// 2. Autenticación (Login / Logout)
// ----------------------------------------------------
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
        if (!response.ok) throw new Error(data.error || 'Error al iniciar sesión');

        const nombreCompleto = `${data.nombre} ${data.apellido}`;
        localStorage.setItem('token', data.token);
        localStorage.setItem('nombre', nombreCompleto);
        loginForm.reset();
        mostrarDashboard(nombreCompleto);
    } catch (error) {
        loginError.textContent = error.message;
    }
});

logoutBtn.addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('nombre');
    dashboardContainer.classList.add('hidden');
    loginContainer.classList.remove('hidden');
});

function mostrarDashboard(nombre) {
    loginContainer.classList.add('hidden');
    dashboardContainer.classList.remove('hidden');
    userNameSpan.textContent = nombre;
    if (userAvatar) {
        const partes = nombre.split(' ');
        userAvatar.textContent = partes.length > 1 ? (partes[0][0] + partes[1][0]).toUpperCase() : partes[0].substring(0, 2).toUpperCase();
    }
    loginError.textContent = '';
    cargarCelulas();
}

// ----------------------------------------------------
// 3. Cargar Datos y Poblar Filtros
// ----------------------------------------------------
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
        poblarFiltrosDropdown();
        filtrarYRenderizar();
    } catch (error) { console.error(error); }
}

const mesesValor = { "ENE":0, "FEB":1, "MAR":2, "ABR":3, "MAY":4, "JUN":5, "JUL":6, "AGO":7, "SEP":8, "OCT":9, "NOV":10, "DIC":11 };
function parsePeriodo(periodoStr) {
    if(!periodoStr) return 0;
    const partes = periodoStr.split('-');
    if(partes.length !== 2) return 0;
    const mesNum = mesesValor[partes[0].toUpperCase()] || 0;
    const anioNum = parseInt(partes[1], 10);
    return (anioNum * 12) + mesNum; 
}

function poblarFiltrosDropdown() {
    const auxActual = filterAuxiliar.value;
    const perActual = filterPeriodo.value;

    const auxiliaresUnicos = [...new Set(todasLasCelulas.map(c => `${c.nombre} ${c.apellido}`))].sort();
    const periodosUnicos = [...new Set(todasLasCelulas.map(c => c.periodo_formacion))];
    periodosUnicos.sort((a, b) => parsePeriodo(b) - parsePeriodo(a));

    filterAuxiliar.innerHTML = '<option value="">Todos los Auxiliares</option>';
    auxiliaresUnicos.forEach(aux => filterAuxiliar.innerHTML += `<option value="${aux}">${aux}</option>`);

    filterPeriodo.innerHTML = '<option value="">Todos los Periodos</option>';
    periodosUnicos.forEach(per => filterPeriodo.innerHTML += `<option value="${per}">${per}</option>`);

    if(auxiliaresUnicos.includes(auxActual)) filterAuxiliar.value = auxActual;
    if(periodosUnicos.includes(perActual)) filterPeriodo.value = perActual;
}

// ----------------------------------------------------
// 4. Lógica de Filtrado y Ordenamiento
// ----------------------------------------------------
searchInput.addEventListener('input', filtrarYRenderizar);
filterAuxiliar.addEventListener('change', filtrarYRenderizar);
filterPeriodo.addEventListener('change', filtrarYRenderizar);
sortSelect.addEventListener('change', filtrarYRenderizar);

function filtrarYRenderizar() {
    const termino = searchInput.value.toLowerCase();
    const auxFiltro = filterAuxiliar.value;
    const perFiltro = filterPeriodo.value;
    const sortValor = sortSelect.value;

    let procesadas = todasLasCelulas.filter(c => {
        const nombreCompleto = `${c.nombre} ${c.apellido}`;
        const coincideTexto = nombreCompleto.toLowerCase().includes(termino) || c.periodo_formacion.toLowerCase().includes(termino);
        const coincideAux = auxFiltro === "" || nombreCompleto === auxFiltro;
        const coincidePer = perFiltro === "" || c.periodo_formacion === perFiltro;
        return coincideTexto && coincideAux && coincidePer;
    });

    procesadas.sort((a, b) => {
        if (sortValor === 'alfabetico') {
            return `${a.nombre} ${a.apellido}`.localeCompare(`${b.nombre} ${b.apellido}`);
        } else if (sortValor === 'recientes' || sortValor === 'antiguos') {
            const valA = parsePeriodo(a.periodo_formacion);
            const valB = parsePeriodo(b.periodo_formacion);
            return sortValor === 'recientes' ? valB - valA : valA - valB;
        } else if (sortValor === 'reuniones') {
            return b.total_reuniones - a.total_reuniones; 
        }
        return 0;
    });

    renderizarTarjetas(procesadas);
}

// ----------------------------------------------------
// 5. Renderizado de Tarjetas
// ----------------------------------------------------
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
                <div class="progress-track"><div class="progress-fill" style="width: ${porcentajeBarra}%"></div></div>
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
// 6. Lógica de Modal: Agregar Reunión
// ----------------------------------------------------
window.abrirModalAgregar = function(celulaId) {
    celulaActivaParaAgregar = celulaId;
    modalAgregarReunion.classList.remove('hidden');
    formAgregarReunion.reset();
    document.getElementById('fecha-nueva-reunion').value = new Date().toISOString().split('T')[0];
}
function cerrarModalAgregar() { modalAgregarReunion.classList.add('hidden'); }
closeAgregarBtn.addEventListener('click', cerrarModalAgregar);
cancelAgregarBtn.addEventListener('click', cerrarModalAgregar);

formAgregarReunion.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fecha = document.getElementById('fecha-nueva-reunion').value;
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/dashboard/reuniones`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, body: JSON.stringify({ celula_id: celulaActivaParaAgregar, fecha }) });
        if (!response.ok) throw new Error('Error al registrar');
        cerrarModalAgregar();
        cargarCelulas(); 
    } catch (error) { alert(error.message); }
});

// ----------------------------------------------------
// 7. Lógica de Modal: Nueva Célula
// ----------------------------------------------------
function cerrarModal() { modalCelula.classList.add('hidden'); formNuevaCelula.reset(); }
closeModalBtn.addEventListener('click', cerrarModal);
cancelModalBtn.addEventListener('click', cerrarModal);

openModalBtn.addEventListener('click', async () => {
    modalCelula.classList.remove('hidden');
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/dashboard/auxiliares`, { headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) throw new Error('Error al cargar auxiliares');
        const auxiliares = await response.json();
        auxiliarSelect.innerHTML = '<option value="">Selecciona un auxiliar...</option>';
        auxiliares.forEach(aux => auxiliarSelect.innerHTML += `<option value="${aux.id}">${aux.nombre} ${aux.apellido}</option>`);
    } catch (error) { alert(error.message); }
});

formNuevaCelula.addEventListener('submit', async (e) => {
    e.preventDefault();
    const auxiliar_id = auxiliarSelect.value;
    const periodo_formacion = `${document.getElementById('mes-select').value}-${document.getElementById('anio-select').value}`;
    const fecha = document.getElementById('fecha-inicial-input').value; // Ahora es opcional en el HTML
    const token = localStorage.getItem('token');
    
    // Si el usuario no selecciona fecha, enviamos null para que el backend solo cree la célula
    const payload = { auxiliar_id, periodo_formacion, fecha: fecha ? fecha : null };

    try {
        const response = await fetch(`${API_URL}/dashboard/celulas`, { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` }, 
            body: JSON.stringify(payload) 
        });
        if (!response.ok) throw new Error('Error al crear la célula');
        cerrarModal();
        cargarCelulas(); 
    } catch (error) { alert(error.message); }
});

// ----------------------------------------------------
// 8. Lógica de Modal: Historial
// ----------------------------------------------------
closeHistorialBtn.addEventListener('click', () => modalHistorial.classList.add('hidden'));

window.abrirHistorial = async function(celulaId) {
    celulaActivaHistorial = celulaId;
    modalHistorial.classList.remove('hidden');
    listaReuniones.innerHTML = '';
    historialVacio.classList.add('hidden');
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/dashboard/celulas/${celulaId}/reuniones`, { headers: { 'Authorization': `Bearer ${token}` } });
        const reuniones = await response.json();
        if (reuniones.length === 0) { historialVacio.classList.remove('hidden'); return; }
        reuniones.forEach(reu => {
            const fechaFormateada = new Date(reu.fecha).toLocaleDateString('es-MX', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' });
            const li = document.createElement('li');
            li.className = 'timeline-item';
            li.innerHTML = `<span class="timeline-date">${fechaFormateada}</span> <button class="btn-delete" onclick="eliminarReunion(${reu.id})">Eliminar</button>`;
            listaReuniones.appendChild(li);
        });
    } catch (error) { console.error('Error al cargar historial', error); }
}

window.eliminarReunion = async function(reunionId) {
    if (!confirm('¿Estás seguro de eliminar esta reunión?')) return;
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_URL}/dashboard/reuniones/${reunionId}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
        if (!response.ok) throw new Error('Error al eliminar');
        abrirHistorial(celulaActivaHistorial);
        cargarCelulas();
    } catch (error) { alert(error.message); }
}

// ----------------------------------------------------
// 9. Lógica de Exportación a PNG (Reporte Global Moderno)
// ----------------------------------------------------
window.generarReporteGlobal = async function() {
    if (todasLasCelulas.length === 0) return alert("No hay datos para exportar.");

    // 1. Calcular Reuniones Totales
    const totalReuniones = todasLasCelulas.reduce((sum, cel) => sum + cel.total_reuniones, 0);
    document.getElementById('rep-total-reu').textContent = totalReuniones;

    // 2. Fecha Actual
    const opciones = { year: 'numeric', month: 'long', day: 'numeric' };
    document.getElementById('report-date').textContent = new Date().toLocaleDateString('es-MX', opciones).toUpperCase();

    // 3. Ordenar Células
    const celulasOrdenadas = [...todasLasCelulas].sort((a, b) => b.total_reuniones - a.total_reuniones);

    // 4. Inyectar Filas
    const reportList = document.getElementById('report-list');
    reportList.innerHTML = '';

    celulasOrdenadas.forEach((c, index) => {
        const li = document.createElement('li');
        li.className = 'rep-row';
        li.innerHTML = `
            <div class="rep-info">
                <div class="rep-rank">#${index + 1}</div>
                <div>
                    <div class="rep-name">${c.nombre} ${c.apellido}</div>
                    <span class="badge-periodo">${c.periodo_formacion}</span>
                </div>
            </div>
            <div class="rep-score">
                <span class="rep-score-val">${c.total_reuniones}</span>
                <span class="rep-score-lbl">Reuniones</span>
            </div>
        `;
        reportList.appendChild(li);
    });

    const reportElement = document.getElementById('global-report');

    // 5. SOLUCIÓN AL ERROR DE CANVAS: Convertir el PNG a Base64 de forma segura
    const logoImg = document.querySelector('.report-logo-img');
    if (logoImg && !logoImg.src.startsWith('data:')) {
        try {
            // Construimos la URL segura usando el origen local (localhost)
            const url = new URL(logoImg.getAttribute('src'), window.location.origin).href;
            const response = await fetch(url);
            const blob = await response.blob();
            const reader = new FileReader();
            
            reader.onloadend = function() {
                logoImg.src = reader.result; 
                logoImg.style.display = 'block'; // Nos aseguramos de que no se oculte
                ejecutarCaptura(reportElement);
            }
            reader.readAsDataURL(blob);
            return; // Esperamos a que el FileReader termine para tomar la foto
        } catch (e) {
            console.warn("Fallo al convertir la imagen, se intentará capturar de todas formas.", e);
            ejecutarCaptura(reportElement); 
        }
    } else {
        ejecutarCaptura(reportElement);
    }
}

// Subfunción para generar la imagen final (Forzado SIEMPRE a Light Mode)
function ejecutarCaptura(elemento) {
    setTimeout(() => {
        html2canvas(elemento, { 
            scale: 2, 
            useCORS: true, 
            backgroundColor: '#F8FAFC' // SIEMPRE BLANCO/CLARO
        }).then(canvas => {
            const link = document.createElement('a');
            link.download = `Leaderboard_Celulas.png`;
            link.href = canvas.toDataURL('image/png');
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }).catch(error => {
            console.error("Error capturando el canvas:", error);
            alert("Hubo un error al generar la imagen. Revisa la consola para más detalles.");
        });
    }, 300); 
}

// ----------------------------------------------------
// 10. Navegación del Menú Lateral (Sidebar SPA)
// ----------------------------------------------------
const navItems = document.querySelectorAll('.nav-item');
const modulos = document.querySelectorAll('.modulo');

navItems.forEach(item => {
    item.addEventListener('click', () => {
        // Ocultar todas las secciones y quitar activos
        navItems.forEach(btn => btn.classList.remove('active'));
        modulos.forEach(mod => mod.classList.add('hidden'));

        // Activar la selección
        item.classList.add('active');
        const targetId = item.getAttribute('data-target');
        document.getElementById(targetId).classList.remove('hidden');

        // Disparar las consultas a la base de datos según el módulo abierto
        if (targetId === 'modulo-pos' || targetId === 'modulo-inventario') {
            if (typeof cargarMerch === 'function') cargarMerch();
        } else if (targetId === 'modulo-finanzas') {
            if (typeof cargarFinanzas === 'function') cargarFinanzas();
        } else if (targetId === 'modulo-celulas') {
            cargarCelulas(); // Refresca las células si regresan a la pestaña principal
        }
    });
});