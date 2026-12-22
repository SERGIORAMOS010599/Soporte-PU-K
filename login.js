class SistemaLoginPUK {
    constructor(urlAppsScript) {
        this.urlAppsScript = urlAppsScript;
        this.storageKey = 'puk_sesion_v1';
        this.activityKey = 'puk_ultima_actividad_v1';
        this.inactividadMaxMs = 60 * 60 * 1000; // 1 hora en milisegundos
        this.intervaloInactividad = null;
        this.usuario = null;
        this.usuariosCache = [];
        this.cerebroCache = [];
        this.filtroCerebro = 'PENDIENTE';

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
            } catch (e) {}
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

    // Solo SUPER_ADMIN tiene control total absoluto; ADMIN obedece las casillas asignadas
    esSuperAdmin(rolParam = null) {
        const rol = String(rolParam !== null ? rolParam : (this.usuario?.rol || ''))
            .toUpperCase()
            .trim();
        return rol === 'SUPER_ADMIN';
    }

    esAdmin(rolParam = null) {
        return this.esSuperAdmin(rolParam);
    }

    iniciar() {
        const guardada = localStorage.getItem(this.storageKey);
        if (guardada) {
            try {
                this.usuario = JSON.parse(guardada);

                if (!this.esSuperAdmin()) {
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
        if (this.esSuperAdmin()) return true;
        return (this.usuario.permisos || []).includes(permiso);
    }

    iniciarControlInactividad() {
        if (!this.usuario || this.esSuperAdmin()) return;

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
            if (!this.usuario || this.esSuperAdmin()) return;
            const ultima = Number(localStorage.getItem(this.activityKey) || Date.now());
            if ((Date.now() - ultima) >= this.inactividadMaxMs) {
                clearInterval(this.intervaloInactividad);
                alert('⏰ Tu sesión se cerró automáticamente tras 1 hora de inactividad. Inicia sesión nuevamente.');
                this.cerrarSesion();
            }
        }, 30000);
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

        if (this.esSuperAdmin() && typeof SistemaAuditoriaPUK !== 'undefined' && !window.appAuditoria) {
            window.appAuditoria = new SistemaAuditoriaPUK('vista-auditoria');
        }
        if (window.appDiagnostico && typeof window.appDiagnostico.renderizarTarjetas === 'function') {
            window.appDiagnostico.renderizarTarjetas();
        }
    }

    renderizarBarraUsuario() {
        const navbar = document.querySelector('.navbar-principal');
        if (!navbar || document.getElementById('puk-user-bar')) return;

        // Pestañas exclusivas de SUPER_ADMIN: Auditoría, Usuarios y Cerebro PU-K
        if (this.esSuperAdmin()) {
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
            if (menuTabs && !document.getElementById('tab-btn-cerebro')) {
                const btnCerebro = document.createElement('button');
                btnCerebro.id = 'tab-btn-cerebro';
                btnCerebro.className = 'tab-btn';
                btnCerebro.innerText = '🧠 Cerebro PU-K';
                btnCerebro.onclick = () => window.appLogin.abrirGestionCerebroPUK();
                menuTabs.appendChild(btnCerebro);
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
        const esSupremo = this.esSuperAdmin();
        const pestanasPermitidas = esSupremo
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
            const permitido = esSupremo || (this.usuario.permisos || []).includes(p.id);
            document.body.classList.toggle(`puk-sin-${p.id}`, !permitido);
        });
    }

    escaparHTML(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    // ==========================================
    // PANEL DE GESTIÓN DE USUARIOS (SOLO SUPER_ADMIN)
    // ==========================================
    actualizarNotaRolUsuario() {
        const sel = document.getElementById('u-rol');
        const nota = document.getElementById('u-rol-nota');
        if (!sel || !nota) return;
        if (sel.value === 'SUPER_ADMIN') {
            nota.innerText = 'Control total absoluto: accede a Usuarios, Auditoría, Cerebro PU-K y todas las pestañas/funciones.';
            nota.style.color = '#ffb74d';
        } else if (sel.value === 'ADMIN') {
            nota.innerText = 'Rol ADMIN controlado: solo tendrá las pestañas y funciones que marques abajo (sin acceso a Usuarios, Auditoría ni aprobar Cerebro PU-K).';
            nota.style.color = '#90caf9';
        } else {
            nota.innerText = 'Rol operativo limitado estrictamente a las casillas seleccionadas.';
            nota.style.color = '#888';
        }
    }

    async abrirGestionUsuarios() {
        if (!this.esSuperAdmin()) return;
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
                            <select id="u-rol" onchange="window.appLogin.actualizarNotaRolUsuario()">
                                <option value="TECNICO">TÉCNICO</option>
                                <option value="ATENCION A CLIENTES">ATENCIÓN A CLIENTES</option>
                                <option value="SAC">SAC</option>
                                <option value="ADMIN">ADMIN (Limitado)</option>
                                <option value="SUPER_ADMIN">SUPER_ADMIN (Supremo)</option>
                            </select>
                            <select id="u-estado">
                                <option value="ACTIVO">ACTIVO</option>
                                <option value="INACTIVO">INACTIVO</option>
                            </select>
                        </div>
                        <small id="u-rol-nota" style="display:block;font-size:0.74rem;color:#888;margin:4px 0 8px 0;"></small>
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
        this.actualizarNotaRolUsuario();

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
                    <td><strong style="color:#fff;">${this.escaparHTML(u.nombre)}</strong><br><small style="color:#888;">${this.escaparHTML(u.correo)}</small></td>
                    <td style="color:${u.rol === 'SUPER_ADMIN' ? '#ffb74d' : '#ccc'};font-weight:${u.rol === 'SUPER_ADMIN' ? 'bold' : 'normal'};">${this.escaparHTML(u.rol)}</td>
                    <td style="color:${u.estado === 'ACTIVO' ? '#00e676' : '#ff5252'};font-weight:bold;">${this.escaparHTML(u.estado)}</td>
                    <td><button class="puk-btn-nav" onclick="window.appLogin.cargarEnFormulario(${idx})">✏️ Editar</button></td>
                </tr>
            `).join('');
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="4" style="color:#ff5252;">❌ ${this.escaparHTML(err.message)}</td></tr>`;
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
        this.actualizarNotaRolUsuario();
    }

    cargarEnFormulario(idx) {
        const u = this.usuariosCache[idx];
        if (!u) return;
        const rolNorm = String(u.rol || 'TECNICO')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .trim();
        const rolesValidos = ['SUPER_ADMIN', 'ADMIN', 'SAC', 'ATENCION A CLIENTES', 'TECNICO'];
        const rolFinal = rolesValidos.includes(rolNorm) ? rolNorm : 'TECNICO';

        document.getElementById('u-correo').value = u.correo;
        document.getElementById('u-correo').readOnly = true;
        document.getElementById('u-nombre').value = u.nombre;
        document.getElementById('u-password').value = '';
        document.getElementById('u-rol').value = rolFinal;
        document.getElementById('u-estado').value = u.estado;
        document.querySelectorAll('input[name="u-pestana"]').forEach(c => c.checked = (u.pestanas || []).includes(c.value));
        document.querySelectorAll('input[name="u-permiso"]').forEach(c => c.checked = (u.permisos || []).includes(c.value));
        this.actualizarNotaRolUsuario();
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

    // ==========================================
    // PANEL DE CEREBRO PU-K (SOLO SUPER_ADMIN)
    // ==========================================
    async abrirGestionCerebroPUK() {
        if (!this.esSuperAdmin()) return;
        const existente = document.getElementById('puk-modal-cerebro');
        if (existente) existente.remove();

        const modalHTML = `
            <div id="puk-modal-cerebro" style="position:fixed; inset:0; background:rgba(0,0,0,0.88); z-index:9998; display:flex; justify-content:center; align-items:center; padding:12px;">
                <div style="background:#141414; border:1px solid #ffb74d; border-radius:12px; width:98%; max-width:1320px; height:92vh; display:flex; flex-direction:column; overflow:hidden; color:#eee; box-shadow:0 15px 45px rgba(0,0,0,0.85);">
                    <div style="padding:14px 18px; background:#1c1c1c; border-bottom:1px solid #333; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                        <div>
                            <h3 style="margin:0; color:#ffb74d;">🧠 Cerebro PU-K (Memoria Autónoma)</h3>
                            <small style="color:#888;">Solo las entradas <b>APROBADAS</b> se responden al instante sin usar Gemini. Usa <code>{ID}</code> en comandos SMS.</small>
                        </div>
                        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                            <button type="button" onclick="window.appLogin.recargarCacheCerebro()" style="background:#263238; color:#80deea; border:1px solid #4dd0e1; border-radius:6px; padding:7px 12px; cursor:pointer; font-size:0.78rem; font-weight:bold;">🔄 Recargar caché</button>
                            <button type="button" onclick="window.appLogin.limpiarFormCerebro()" style="background:#1b5e20; color:#fff; border:1px solid #4caf50; border-radius:6px; padding:7px 12px; cursor:pointer; font-size:0.78rem; font-weight:bold;">➕ Enseñar nuevo</button>
                            <button type="button" onclick="document.getElementById('puk-modal-cerebro').remove()" style="background:#2b2b2b; color:#fff; border:1px solid #444; border-radius:6px; padding:7px 12px; cursor:pointer; font-weight:bold;">✖</button>
                        </div>
                    </div>

                    <div style="flex:1; display:grid; grid-template-columns:1.15fr 1fr; gap:0; overflow:hidden;">
                        <!-- LISTA -->
                        <div style="display:flex; flex-direction:column; border-right:1px solid #2b2b2b; overflow:hidden;">
                            <div style="padding:10px 12px; background:#191919; border-bottom:1px solid #2b2b2b; display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                                <button type="button" id="cb-tab-PENDIENTE" onclick="window.appLogin.cambiarFiltroCerebro('PENDIENTE')" style="padding:5px 10px; border-radius:6px; border:1px solid #ffb74d; cursor:pointer; font-size:0.76rem; font-weight:bold;">⏳ Pendientes</button>
                                <button type="button" id="cb-tab-APROBADO" onclick="window.appLogin.cambiarFiltroCerebro('APROBADO')" style="padding:5px 10px; border-radius:6px; border:1px solid #4caf50; cursor:pointer; font-size:0.76rem; font-weight:bold;">✅ Aprobados</button>
                                <button type="button" id="cb-tab-TODOS" onclick="window.appLogin.cambiarFiltroCerebro('TODOS')" style="padding:5px 10px; border-radius:6px; border:1px solid #666; cursor:pointer; font-size:0.76rem; font-weight:bold;">📋 Todos</button>
                                <input type="text" id="cb-buscar" oninput="window.appLogin.renderizarListaCerebro()" placeholder="Buscar modelo o palabra..." style="flex:1; min-width:140px; padding:5px 9px; background:#111; border:1px solid #444; color:#fff; border-radius:6px; font-size:0.78rem;">
                            </div>
                            <div id="cb-lista" style="flex:1; overflow-y:auto; padding:10px; display:flex; flex-direction:column; gap:8px;">
                                <p style="text-align:center; color:#888; padding:25px;">⏳ Cargando memoria de PU-K...</p>
                            </div>
                        </div>

                        <!-- EDITOR -->
                        <form id="cb-form" style="padding:14px; overflow-y:auto; display:flex; flex-direction:column; gap:9px; background:#171717;">
                            <strong id="cb-form-titulo" style="color:#ffb74d; font-size:0.95rem;">➕ Nuevo Conocimiento</strong>
                            <input type="hidden" id="cb-id">
                            <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
                                <div>
                                    <label style="display:block; color:#aaa; font-size:0.72rem; margin-bottom:3px;">Tipo</label>
                                    <select id="cb-tipo" style="width:100%; padding:7px; background:#111; border:1px solid #444; color:#fff; border-radius:6px; font-size:0.8rem;">
                                        <option value="SMS">SMS</option>
                                        <option value="CHAT">CHAT</option>
                                        <option value="DIAGNOSTICO">DIAGNOSTICO</option>
                                    </select>
                                </div>
                                <div>
                                    <label style="display:block; color:#aaa; font-size:0.72rem; margin-bottom:3px;">Marca / Modelo</label>
                                    <input type="text" id="cb-marca" value="GENERAL" placeholder="Ej. SUNTECH ST8230" style="width:100%; padding:7px; background:#111; border:1px solid #444; color:#fff; border-radius:6px; font-size:0.8rem; box-sizing:border-box;">
                                </div>
                                <div>
                                    <label style="display:block; color:#aaa; font-size:0.72rem; margin-bottom:3px;">Estado</label>
                                    <select id="cb-estado" style="width:100%; padding:7px; background:#111; border:1px solid #444; color:#fff; border-radius:6px; font-size:0.8rem;">
                                        <option value="APROBADO">APROBADO</option>
                                        <option value="PENDIENTE">PENDIENTE</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label style="display:block; color:#aaa; font-size:0.72rem; margin-bottom:3px;">Palabras clave (separadas por coma) *</label>
                                <input type="text" id="cb-claves" required placeholder="Ej. corte motor, apagar motor, inmovilizar" style="width:100%; padding:7px; background:#111; border:1px solid #444; color:#fff; border-radius:6px; font-size:0.8rem; box-sizing:border-box;">
                            </div>
                            <div>
                                <label style="display:block; color:#aaa; font-size:0.72rem; margin-bottom:3px;">Pregunta de referencia (opcional)</label>
                                <input type="text" id="cb-pregunta" placeholder="Ej. ¿Cómo apago el motor en un ST8230?" style="width:100%; padding:7px; background:#111; border:1px solid #444; color:#fff; border-radius:6px; font-size:0.8rem; box-sizing:border-box;">
                            </div>
                            <div>
                                <label style="display:block; color:#aaa; font-size:0.72rem; margin-bottom:3px;">Respuesta formal * (admite {ID}, {ECONOMICO}, {MODELO} y [BOTON: reiniciar])</label>
                                <textarea id="cb-respuesta" required rows="6" placeholder="Redacción exacta que responderá PU-K..." style="width:100%; padding:8px; background:#111; border:1px solid #444; color:#fff; border-radius:6px; font-size:0.8rem; resize:vertical; box-sizing:border-box;"></textarea>
                            </div>
                            <div>
                                <label style="display:block; color:#aaa; font-size:0.72rem; margin-bottom:3px;">Comandos SMS (1 por línea; respeta espacios iniciales en Teltonika/Ruptela)</label>
                                <textarea id="cb-comandos" rows="3" placeholder="CMD;{ID};04;01" style="width:100%; padding:8px; background:#111; border:1px solid #444; color:#ffb74d; font-family:monospace; border-radius:6px; font-size:0.8rem; resize:vertical; box-sizing:border-box;"></textarea>
                            </div>
                            <div style="display:flex; gap:8px; margin-top:4px;">
                                <button type="submit" id="cb-btn-guardar" style="flex:1; background:#00c853; color:#000; border:none; border-radius:6px; padding:10px; font-weight:bold; cursor:pointer;">💾 Guardar en Cerebro</button>
                                <button type="button" onclick="window.appLogin.limpiarFormCerebro()" style="background:#2b2b2b; color:#fff; border:1px solid #444; border-radius:6px; padding:10px 14px; cursor:pointer;">Limpiar</button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHTML);

        document.getElementById('cb-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.guardarItemCerebro();
        });

        await this.cargarCerebroPUK();
    }

    async cargarCerebroPUK() {
        const cont = document.getElementById('cb-lista');
        try {
            const res = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'obtener_cerebro',
                    adminCorreo: this.usuario.correo,
                    adminHash: this.usuario.tokenHash
                })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            this.cerebroCache = data.items || [];
            this.cambiarFiltroCerebro(this.filtroCerebro || 'PENDIENTE');
        } catch (err) {
            if (cont) cont.innerHTML = `<p style="color:#ff5252; text-align:center;">❌ ${this.escaparHTML(err.message)}</p>`;
        }
    }

    cambiarFiltroCerebro(filtro) {
        this.filtroCerebro = filtro;
        const pendCount = this.cerebroCache.filter(x => x.estado === 'PENDIENTE').length;
        const aprCount = this.cerebroCache.filter(x => x.estado === 'APROBADO').length;

        const estilos = {
            PENDIENTE: { id: 'cb-tab-PENDIENTE', txt: `⏳ Pendientes (${pendCount})`, color: '#ffb74d' },
            APROBADO: { id: 'cb-tab-APROBADO', txt: `✅ Aprobados (${aprCount})`, color: '#4caf50' },
            TODOS: { id: 'cb-tab-TODOS', txt: `📋 Todos (${this.cerebroCache.length})`, color: '#ccc' }
        };
        Object.keys(estilos).forEach(k => {
            const b = document.getElementById(estilos[k].id);
            if (!b) return;
            b.innerText = estilos[k].txt;
            b.style.background = (k === filtro) ? estilos[k].color : 'transparent';
            b.style.color = (k === filtro) ? '#111' : estilos[k].color;
        });
        this.renderizarListaCerebro();
    }

    renderizarListaCerebro() {
        const cont = document.getElementById('cb-lista');
        if (!cont) return;
        const q = String(document.getElementById('cb-buscar')?.value || '').toLowerCase().trim();

        const filtrados = this.cerebroCache.filter(item => {
            if (this.filtroCerebro !== 'TODOS' && item.estado !== this.filtroCerebro) return false;
            if (!q) return true;
            return `${item.marcaModelo} ${item.palabrasClave} ${item.preguntaEjemplo} ${item.respuestaFormal}`.toLowerCase().includes(q);
        });

        if (filtrados.length === 0) {
            cont.innerHTML = `<p style="text-align:center; color:#777; padding:30px;">Sin registros en esta vista.</p>`;
            return;
        }

        cont.innerHTML = filtrados.map(item => {
            const esPend = item.estado === 'PENDIENTE';
            const colorEst = esPend ? '#ffb74d' : '#00e676';
            const idEsc = this.escaparHTML(item.id);
            return `
                <div style="background:#1c1c1c; border:1px solid ${esPend ? '#ffb74d66' : '#2e2e2e'}; border-left:3px solid ${colorEst}; border-radius:8px; padding:10px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
                        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                            <span style="font-size:0.7rem; padding:2px 6px; border-radius:4px; background:#2a2a2a; color:#90caf9; font-weight:bold;">${this.escaparHTML(item.tipo)}</span>
                            <strong style="color:#fff; font-size:0.82rem;">${this.escaparHTML(item.marcaModelo)}</strong>
                            <span style="font-size:0.7rem; color:#888;">Usado: ${item.vecesUsado}x</span>
                        </div>
                        <span style="font-size:0.7rem; color:${colorEst}; font-weight:bold;">${this.escaparHTML(item.estado)}</span>
                    </div>
                    <div style="font-size:0.75rem; color:#ffb74d; margin-bottom:4px;"><b>Claves:</b> ${this.escaparHTML(item.palabrasClave)}</div>
                    ${item.preguntaEjemplo ? `<div style="font-size:0.73rem; color:#aaa; margin-bottom:4px;"><i>"${this.escaparHTML(item.preguntaEjemplo)}"</i></div>` : ''}
                    <div style="font-size:0.73rem; color:#ccc; max-height:46px; overflow:hidden; margin-bottom:8px;">${this.escaparHTML(item.respuestaFormal)}</div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${esPend ? `<button type="button" onclick="window.appLogin.aprobarItemCerebro('${idEsc}')" style="background:#00c853; color:#000; border:none; border-radius:5px; padding:4px 9px; font-size:0.72rem; font-weight:bold; cursor:pointer;">✅ Aprobar</button>` : ''}
                        <button type="button" onclick="window.appLogin.editarItemCerebro('${idEsc}')" style="background:#1e3a5f; color:#90caf9; border:1px solid #42a5f5; border-radius:5px; padding:4px 9px; font-size:0.72rem; font-weight:bold; cursor:pointer;">✏️ Editar</button>
                        <button type="button" onclick="window.appLogin.eliminarItemCerebro('${idEsc}')" style="background:#3a1919; color:#ff8a80; border:1px solid #e53935; border-radius:5px; padding:4px 9px; font-size:0.72rem; font-weight:bold; cursor:pointer;">🗑️ Eliminar</button>
                    </div>
                </div>
            `;
        }).join('');
    }

    limpiarFormCerebro() {
        document.getElementById('cb-form-titulo').innerText = '➕ Nuevo Conocimiento';
        document.getElementById('cb-id').value = '';
        document.getElementById('cb-tipo').value = 'SMS';
        document.getElementById('cb-marca').value = 'GENERAL';
        document.getElementById('cb-estado').value = 'APROBADO';
        document.getElementById('cb-claves').value = '';
        document.getElementById('cb-pregunta').value = '';
        document.getElementById('cb-respuesta').value = '';
        document.getElementById('cb-comandos').value = '';
    }

    editarItemCerebro(id) {
        const item = this.cerebroCache.find(x => x.id === id);
        if (!item) return;
        document.getElementById('cb-form-titulo').innerText = `✏️ Editando: ${item.id}`;
        document.getElementById('cb-id').value = item.id;
        document.getElementById('cb-tipo').value = item.tipo;
        document.getElementById('cb-marca').value = item.marcaModelo;
        document.getElementById('cb-estado').value = item.estado;
        document.getElementById('cb-claves').value = item.palabrasClave;
        document.getElementById('cb-pregunta').value = item.preguntaEjemplo;
        document.getElementById('cb-respuesta').value = item.respuestaFormal;
        document.getElementById('cb-comandos').value = item.comandosSMS;
    }

    async guardarItemCerebro() {
        const btn = document.getElementById('cb-btn-guardar');
        btn.disabled = true;
        btn.innerText = '⏳ Guardando...';

        const payload = {
            accion: 'guardar_cerebro',
            adminCorreo: this.usuario.correo,
            adminHash: this.usuario.tokenHash,
            id: document.getElementById('cb-id').value.trim(),
            tipo: document.getElementById('cb-tipo').value,
            marcaModelo: document.getElementById('cb-marca').value.trim() || 'GENERAL',
            estado: document.getElementById('cb-estado').value,
            palabrasClave: document.getElementById('cb-claves').value.trim(),
            preguntaEjemplo: document.getElementById('cb-pregunta').value.trim(),
            respuestaFormal: document.getElementById('cb-respuesta').value,
            comandosSMS: document.getElementById('cb-comandos').value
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
            this.limpiarFormCerebro();
            await this.cargarCerebroPUK();
        } catch (err) {
            alert('❌ ' + err.message);
        } finally {
            btn.disabled = false;
            btn.innerText = '💾 Guardar en Cerebro';
        }
    }

    async aprobarItemCerebro(id) {
        try {
            const res = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'aprobar_cerebro',
                    adminCorreo: this.usuario.correo,
                    adminHash: this.usuario.tokenHash,
                    id
                })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            await this.cargarCerebroPUK();
        } catch (err) {
            alert('❌ ' + err.message);
        }
    }

    async eliminarItemCerebro(id) {
        if (!confirm('¿Eliminar definitivamente este registro de Cerebro PU-K?')) return;
        try {
            const res = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'eliminar_cerebro',
                    adminCorreo: this.usuario.correo,
                    adminHash: this.usuario.tokenHash,
                    id
                })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            if (document.getElementById('cb-id')?.value === id) this.limpiarFormCerebro();
            await this.cargarCerebroPUK();
        } catch (err) {
            alert('❌ ' + err.message);
        }
    }

    async recargarCacheCerebro() {
        try {
            const res = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'recargar_cerebro',
                    adminCorreo: this.usuario.correo,
                    adminHash: this.usuario.tokenHash
                })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error);
            alert('✅ ' + data.mensaje);
        } catch (err) {
            alert('❌ ' + err.message);
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.appLogin = new SistemaLoginPUK(
        "https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec"
    );
});
