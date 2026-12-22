class SistemaLoginPUK {
    constructor(urlAppsScript) {
        this.urlAppsScript = urlAppsScript;
        this.storageKey = 'puk_sesion_v1';
        this.activityKey = 'puk_ultima_actividad_v1';
        this.inactividadMaxMs = 60 * 60 * 1000; // 1 hora en milisegundos
        this.intervaloInactividad = null;
        this.usuario = null;
        this.usuariosCache = [];

        this.catalogoPestanas = [
            { id: 'stock', label: 'Inventario Stock' },
            { id: 'satelitales', label: 'Equipos Satelitales' },
            { id: 'soporte', label: 'Soporte Técnico' },
            { id: 'monitores', label: 'Monitores Globales' },
            { id: 'diagnostico', label: 'Diagnóstico en Vivo' }
        ];

        this.catalogoPermisos = [
            { id: 'editar', label: 'Editar / Agregar equipos' },
            { id: 'mover', label: 'Mover Stock / Salidas / Satelitales' },
            { id: 'jasper', label: 'Consultar / Cambiar Jasper' },
            { id: 'masivo', label: 'Reinicio Masivo SMS' },
            { id: 'correos', label: 'Enviar correos con PU-K' },
            { id: 'seguimiento', label: 'Seguimiento cliente (Diagnóstico)' }
        ];

        this.instalarInterceptorAuditoria();
        this.iniciar();
    }

    // Inyecta automáticamente usuarioCorreo y usuarioNombre en cada POST hacia Apps Script
    instalarInterceptorAuditoria() {
        if (window._pukFetchInterceptado) return;
        window._pukFetchInterceptado = true;

        const fetchOriginal = window.fetch.bind(window);
        const self = this;

        window.fetch = function(input, init) {
            try {
                const url = typeof input === 'string' ? input : (input && input.url) || '';
                if (url.includes('script.google.com/macros/s/') && init && init.method === 'POST' && typeof init.body === 'string') {
                    const user = self.obtenerUsuarioActual();
                    if (user) {
                        const bodyObj = JSON.parse(init.body);
                        if (!bodyObj.usuarioCorreo) bodyObj.usuarioCorreo = user.correo;
                        if (!bodyObj.usuarioNombre) bodyObj.usuarioNombre = user.nombre;
                        init = { ...init, body: JSON.stringify(bodyObj) };
                    }
                }
            } catch (e) {
                // Si no es JSON válido, continúa sin alterar
            }
            return fetchOriginal(input, init);
        };
    }

    registrarEventoAuditoria(modulo, accion, identificador, detalle) {
        if (!this.usuario) return;
        fetch(this.urlAppsScript, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
                accion: 'registrar_auditoria',
                usuarioCorreo: this.usuario.correo,
                usuarioNombre: this.usuario.nombre,
                modulo: modulo,
                tipoAccion: accion,
                identificador: identificador,
                detalle: detalle
            })
        }).catch(() => {});
    }

    esAdmin(rolParam = null) {
        const rol = String(rolParam !== null ? rolParam : (this.usuario?.rol || ''))
            .toUpperCase()
            .trim();
        return rol === 'ADMIN' || rol === 'SUPER_ADMIN';
    }

    iniciar() {
        const guardada = localStorage.getItem(this.storageKey);
        if (guardada) {
            try {
                this.usuario = JSON.parse(guardada);

                // Validar si expiró por inactividad antes de restaurar sesión (solo no ADMIN/SUPER_ADMIN)
                if (!this.esAdmin()) {
                    const ultima = Number(localStorage.getItem(this.activityKey) || 0);
                    if (ultima && (Date.now() - ultima) >= this.inactividadMaxMs) {
                        localStorage.removeItem(this.storageKey);
                        localStorage.removeItem(this.activityKey);
                        this.usuario = null;
                        this.mostrarPantallaLogin();
                        return;
                    }
                }

                this.activarSesionEnUI();
                return;
            } catch (e) {
                localStorage.removeItem(this.storageKey);
            }
        }
        this.mostrarPantallaLogin();
    }

    obtenerUsuarioActual() {
        return this.usuario;
    }

    tienePermiso(permiso) {
        if (!this.usuario) return false;
        if (this.esAdmin()) return true;
        return (this.usuario.permisos || []).includes(permiso);
    }

    iniciarControlInactividad() {
        if (!this.usuario || this.esAdmin()) return;

        const actualizarMarca = () => {
            localStorage.setItem(this.activityKey, String(Date.now()));
        };

        actualizarMarca();

        if (!window._pukListenersInactividad) {
            window._pukListenersInactividad = true;
            ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'].forEach(ev => {
                document.addEventListener(ev, actualizarMarca, { passive: true });
            });
        }

        if (this.intervaloInactividad) clearInterval(this.intervaloInactividad);
        this.intervaloInactividad = setInterval(() => {
            if (!this.usuario || this.esAdmin()) return;
            const ultima = Number(localStorage.getItem(this.activityKey) || Date.now());
            if ((Date.now() - ultima) >= this.inactividadMaxMs) {
                clearInterval(this.intervaloInactividad);
                alert('⏰ Tu sesión se cerró automáticamente tras 1 hora de inactividad. Inicia sesión nuevamente.');
                this.cerrarSesion();
            }
        }, 30000); // Revisa cada 30 segundos
    }

    mostrarPantallaLogin() {
        if (document.getElementById('puk-login-overlay')) return;
        const overlay = document.createElement('div');
        overlay.id = 'puk-login-overlay';
        overlay.innerHTML = `
            <div class="puk-login-card">
                <img src="img/puka-pc-web.png" alt="PU-K" class="puk-login-logo">
                <h2>IDT TECNOLOGÍAS - PU-K</h2>
                <p>Inicia sesión con tu correo corporativo</p>
                <form id="puk-form-login">
                    <div class="puk-login-field">
                        <label>Correo</label>
                        <input type="email" id="puk-login-correo" placeholder="nombre@idttecnologias.mx" required autocomplete="username">
                    </div>
                    <div class="puk-login-field">
                        <label>Contraseña</label>
                        <input type="password" id="puk-login-pass" placeholder="••••••••" required autocomplete="current-password">
                    </div>
                    <button type="submit" id="puk-login-submit" class="puk-login-btn">Iniciar Sesión</button>
                    <div id="puk-login-error" class="puk-login-error"></div>
                </form>
            </div>
        `;
        document.body.appendChild(overlay);

        document.getElementById('puk-form-login').addEventListener('submit', (e) => {
            e.preventDefault();
            this.procesarLogin();
        });
    }

    async procesarLogin() {
        const correo = document.getElementById('puk-login-correo').value.trim().toLowerCase();
        const password = document.getElementById('puk-login-pass').value;
        const btn = document.getElementById('puk-login-submit');
        const errDiv = document.getElementById('puk-login-error');

        btn.disabled = true;
        btn.innerText = 'Verificando...';
        errDiv.innerText = '';

        try {
            const res = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({ accion: 'login_puk', correo, password })
            });
            const data = await res.json();

            if (!data.success) {
                throw new Error(data.error || 'Credenciales inválidas.');
            }

            this.usuario = data.usuario;
            localStorage.setItem(this.storageKey, JSON.stringify(this.usuario));
            localStorage.setItem(this.activityKey, String(Date.now()));

            const overlay = document.getElementById('puk-login-overlay');
            if (overlay) overlay.remove();

            this.activarSesionEnUI();
        } catch (err) {
            errDiv.innerText = '❌ ' + err.message;
        } finally {
            btn.disabled = false;
            btn.innerText = 'Iniciar Sesión';
        }
    }

    cerrarSesion() {
        if (this.intervaloInactividad) clearInterval(this.intervaloInactividad);
        localStorage.removeItem(this.storageKey);
        localStorage.removeItem(this.activityKey);
        this.usuario = null;
        location.reload();
    }

    activarSesionEnUI() {
        this.renderizarBarraUsuario();
        this.aplicarPermisos();
        this.iniciarControlInactividad();

        if (this.esAdmin() && typeof SistemaAuditoriaPUK !== 'undefined' && !window.appAuditoria) {
            window.appAuditoria = new SistemaAuditoriaPUK('vista-auditoria');
        }
        if (window.appDiagnostico && typeof window.appDiagnostico.renderizarTarjetas === 'function') {
            window.appDiagnostico.renderizarTarjetas();
        }
    }

    renderizarBarraUsuario() {
        const navbar = document.querySelector('.navbar-principal');
        if (!navbar || document.getElementById('puk-user-bar')) return;

        // Pestañas exclusivas de ADMIN / SUPER_ADMIN: Auditoría y Usuarios
        if (this.esAdmin()) {
            const menuTabs = document.querySelector('.menu-tabs');
            if (menuTabs && !document.getElementById('tab-btn-auditoria')) {
                const btnAuditoria = document.createElement('button');
                btnAuditoria.id = 'tab-btn-auditoria';
                btnAuditoria.className = 'tab-btn';
                btnAuditoria.innerText = 'Auditoría';
                btnAuditoria.onclick = () => {
                    if (window.appSoporte) window.appSoporte.cambiarVista('auditoria');
                };
                menuTabs.appendChild(btnAuditoria);
            }
            if (menuTabs && !document.getElementById('tab-btn-usuarios')) {
                const btnUsuarios = document.createElement('button');
                btnUsuarios.id = 'tab-btn-usuarios';
                btnUsuarios.className = 'tab-btn';
                btnUsuarios.innerText = 'Usuarios';
                btnUsuarios.onclick = () => window.appLogin.abrirGestionUsuarios();
                menuTabs.appendChild(btnUsuarios);
            }
        }

        const bar = document.createElement('div');
        bar.id = 'puk-user-bar';
        bar.className = 'puk-user-bar';
        bar.innerHTML = `
            <span class="puk-user-pill">👤 <strong>${this.usuario.nombre}</strong></span>
            <button class="puk-btn-nav puk-btn-salir" onclick="window.appLogin.cerrarSesion()">🚪 Salir</button>
        `;
        navbar.appendChild(bar);
    }

    aplicarPermisos() {
        if (!this.usuario) return;
        const esAdministrador = this.esAdmin();
        const pestanasPermitidas = esAdministrador
            ? this.catalogoPestanas.map(p => p.id)
            : (this.usuario.pestanas || []);

        const botonesTab = document.querySelectorAll('.menu-tabs .tab-btn');
        botonesTab.forEach(btn => {
            const match = (btn.getAttribute('onclick') || '').match(/cambiarVista\('([^']+)'\)/);
            if (match) {
                const idVista = match[1];
                btn.style.display = pestanasPermitidas.includes(idVista) ? '' : 'none';
            }
        });

        if (!pestanasPermitidas.includes('soporte') && pestanasPermitidas.length > 0) {
            const esperarSoporte = setInterval(() => {
                if (window.appSoporte && typeof window.appSoporte.cambiarVista === 'function') {
                    clearInterval(esperarSoporte);
                    window.appSoporte.cambiarVista(pestanasPermitidas[0]);
                }
            }, 80);
        }

        this.catalogoPermisos.forEach(p => {
            const permitido = esAdministrador || (this.usuario.permisos || []).includes(p.id);
            document.body.classList.toggle(`puk-sin-${p.id}`, !permitido);
        });
    }

    // ==========================================
    // PANEL DE GESTIÓN DE USUARIOS (ADMIN / SUPER_ADMIN)
    // ==========================================
    async abrirGestionUsuarios() {
        let modal = document.getElementById('puk-modal-usuarios');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'puk-modal-usuarios';
            document.body.appendChild(modal);
        }

        const checksPestanas = this.catalogoPestanas.map(p =>
            `<label><input type="checkbox" name="u-pestana" value="${p.id}" checked> ${p.label}</label>`
        ).join('');

        const checksPermisos = this.catalogoPermisos.map(p =>
            `<label><input type="checkbox" name="u-permiso" value="${p.id}" checked> ${p.label}</label>`
        ).join('');

        modal.innerHTML = `
            <div class="puk-modal-box">
                <div class="puk-modal-header">
                    <h3>👥 Gestión de Usuarios PU-K</h3>
                    <button onclick="document.getElementById('puk-modal-usuarios').remove()" style="background:none;border:none;color:#aaa;font-size:20px;cursor:pointer;">✖</button>
                </div>
                <div class="puk-modal-body">
                    <div>
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                            <strong style="color:#ccc;">Usuarios registrados</strong>
                            <button class="puk-btn-nav" onclick="window.appLogin.limpiarFormularioUsuario()">➕ Nuevo</button>
                        </div>
                        <table class="puk-tabla-usuarios">
                            <thead>
                                <tr><th>Usuario</th><th>Rol</th><th>Estado</th><th></th></tr>
                            </thead>
                            <tbody id="puk-tbody-usuarios">
                                <tr><td colspan="4" style="color:#888;text-align:center;">Cargando...</td></tr>
                            </tbody>
                        </table>
                    </div>
                    <form id="puk-form-usuario" class="puk-form-usuario">
                        <strong id="puk-form-titulo" style="color:#ffb74d;display:block;margin-bottom:10px;">Crear / Editar Usuario</strong>
                        <input type="email" id="u-correo" placeholder="Correo (usuario)" required>
                        <input type="text" id="u-nombre" placeholder="Nombre completo" required>
                        <input type="password" id="u-password" placeholder="Contraseña (dejar vacío para no cambiar)">
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                            <select id="u-rol">
                                <option value="ADMIN">ADMIN</option>
                                <option value="SAC">SAC</option>
                                <option value="ATENCION A CLIENTES">ATENCIÓN A CLIENTES</option>
                                <option value="TECNICO">TÉCNICO</option>
                            </select>
                            <select id="u-estado">
                                <option value="ACTIVO">ACTIVO</option>
                                <option value="INACTIVO">INACTIVO</option>
                            </select>
                        </div>
                        <small style="color:#aaa;">Pestañas visibles:</small>
                        <div class="puk-checks-grid">${checksPestanas}</div>
                        <small style="color:#aaa;">Funciones permitidas:</small>
                        <div class="puk-checks-grid">${checksPermisos}</div>
                        <button type="submit" id="u-btn-guardar" class="puk-login-btn">💾 Guardar Usuario</button>
                    </form>
                </div>
            </div>
        `;

        document.getElementById('puk-form-usuario').addEventListener('submit', (e) => {
            e.preventDefault();
            this.guardarUsuario();
        });

        await this.cargarListaUsuarios();
    }

    async cargarListaUsuarios() {
        const tbody = document.getElementById('puk-tbody-usuarios');
        try {
            const res = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'listar_usuarios',
                    adminCorreo: this.usuario.correo,
                    adminHash: this.usuario.tokenHash
                })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);

            this.usuariosCache = data.usuarios || [];
            tbody.innerHTML = this.usuariosCache.map((u, idx) => `
                <tr>
                    <td><strong style="color:#fff;">${u.nombre}</strong><br><small style="color:#888;">${u.correo}</small></td>
                    <td>${u.rol}</td>
                    <td style="color:${u.estado === 'ACTIVO' ? '#00e676' : '#ff5252'};font-weight:bold;">${u.estado}</td>
                    <td><button class="puk-btn-nav" onclick="window.appLogin.cargarEnFormulario(${idx})">✏️ Editar</button></td>
                </tr>
            `).join('');
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="4" style="color:#ff5252;">❌ ${err.message}</td></tr>`;
        }
    }

    limpiarFormularioUsuario() {
        document.getElementById('u-correo').value = '';
        document.getElementById('u-correo').readOnly = false;
        document.getElementById('u-nombre').value = '';
        document.getElementById('u-password').value = '';
        document.getElementById('u-rol').value = 'TECNICO';
        document.getElementById('u-estado').value = 'ACTIVO';
        document.querySelectorAll('input[name="u-pestana"], input[name="u-permiso"]').forEach(c => c.checked = true);
    }

    cargarEnFormulario(idx) {
        const u = this.usuariosCache[idx];
        if (!u) return;
        const rolNorm = String(u.rol || 'TECNICO')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .trim();
        const rolesValidos = ['ADMIN', 'SAC', 'ATENCION A CLIENTES', 'TECNICO'];
        const rolFinal = rolNorm === 'SUPER_ADMIN'
            ? 'ADMIN'
            : (rolesValidos.includes(rolNorm) ? rolNorm : 'TECNICO');

        document.getElementById('u-correo').value = u.correo;
        document.getElementById('u-correo').readOnly = true;
        document.getElementById('u-nombre').value = u.nombre;
        document.getElementById('u-password').value = '';
        document.getElementById('u-rol').value = rolFinal;
        document.getElementById('u-estado').value = u.estado;
        document.querySelectorAll('input[name="u-pestana"]').forEach(c => c.checked = (u.pestanas || []).includes(c.value));
        document.querySelectorAll('input[name="u-permiso"]').forEach(c => c.checked = (u.permisos || []).includes(c.value));
    }

    async guardarUsuario() {
        const btn = document.getElementById('u-btn-guardar');
        btn.disabled = true;
        btn.innerText = 'Guardando...';

        const payload = {
            accion: 'guardar_usuario',
            adminCorreo: this.usuario.correo,
            adminHash: this.usuario.tokenHash,
            correo: document.getElementById('u-correo').value.trim().toLowerCase(),
            nombre: document.getElementById('u-nombre').value.trim(),
            password: document.getElementById('u-password').value,
            rol: document.getElementById('u-rol').value,
            estado: document.getElementById('u-estado').value,
            pestanas: Array.from(document.querySelectorAll('input[name="u-pestana"]:checked')).map(c => c.value),
            permisos: Array.from(document.querySelectorAll('input[name="u-permiso"]:checked')).map(c => c.value)
        };

        try {
            const res = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);

            alert('✅ ' + data.mensaje);
            this.limpiarFormularioUsuario();
            await this.cargarListaUsuarios();
        } catch (err) {
            alert('❌ ' + err.message);
        } finally {
            btn.disabled = false;
            btn.innerText = '💾 Guardar Usuario';
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.appLogin = new SistemaLoginPUK(
        "https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec"
    );
});
