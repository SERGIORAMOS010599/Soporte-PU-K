// auditoria.js
class SistemaAuditoriaPUK {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        this.urlAppsScript = "https://script.google.com/macros/s/AKfycbxua3f3WK8cOQVV8NGFHaRJ4D7omCK7CptzXtDprnTpooGY-fZxw7m5XoHQgQOAMa2V/exec";
        this.eventos = [];
        this.renderizarEstructura();
    }

    renderizarEstructura() {
        if (!this.container) return;
        this.container.innerHTML = `
            <div class="auditoria-container">
                <div class="auditoria-header">
                    <div>
                        <h2 class="auditoria-titulo">🛡️ Bitácora de Auditoría PU-K</h2>
                        <p class="auditoria-subtitulo">Historial de movimientos, comandos SMS, cambios en Jasper y gestión de usuarios.</p>
                    </div>
                    <div class="auditoria-controles">
                        <input type="text" id="aud-filtro-texto" class="auditoria-input" placeholder="Buscar ID, IMEI, ESN, usuario..." oninput="window.appAuditoria.filtrarYRenderizar()">
                        <select id="aud-filtro-usuario" class="auditoria-select" onchange="window.appAuditoria.filtrarYRenderizar()">
                            <option value="TODOS">👤 Todos los usuarios</option>
                        </select>
                        <select id="aud-filtro-modulo" class="auditoria-select" onchange="window.appAuditoria.filtrarYRenderizar()">
                            <option value="TODOS">📂 Todos los módulos</option>
                            <option value="Stock">Stock</option>
                            <option value="Soporte">Soporte / SMS</option>
                            <option value="Satelitales">Satelitales</option>
                            <option value="Jasper">Telcel Jasper</option>
                            <option value="Correos">Correos</option>
                            <option value="Usuarios">Usuarios</option>
                            <option value="Sesión">Sesión</option>
                        </select>
                        <button class="auditoria-btn" onclick="window.appAuditoria.cargarEventos()">🔄 Actualizar</button>
                        <button class="auditoria-btn auditoria-btn-excel" onclick="window.appAuditoria.exportarExcel()">📥 Excel</button>
                    </div>
                </div>

                <div class="auditoria-stats">
                    <div class="auditoria-stat-card">
                        <div class="auditoria-stat-num" id="aud-stat-total">0</div>
                        <div class="auditoria-stat-lbl">Eventos visibles</div>
                    </div>
                    <div class="auditoria-stat-card">
                        <div class="auditoria-stat-num" id="aud-stat-sms" style="color:#ff9800;">0</div>
                        <div class="auditoria-stat-lbl">Comandos SMS</div>
                    </div>
                    <div class="auditoria-stat-card">
                        <div class="auditoria-stat-num" id="aud-stat-movs" style="color:#64b5f6;">0</div>
                        <div class="auditoria-stat-lbl">Movimientos Inv.</div>
                    </div>
                </div>

                <div class="auditoria-table-wrapper">
                    <table class="auditoria-table">
                        <thead>
                            <tr>
                                <th style="width: 145px;">Fecha y Hora</th>
                                <th style="width: 180px;">Usuario</th>
                                <th style="width: 115px;">Módulo</th>
                                <th style="width: 185px;">Acción</th>
                                <th style="width: 150px;">Identificador</th>
                                <th>Detalle</th>
                            </tr>
                        </thead>
                        <tbody id="aud-tbody">
                            <tr><td colspan="6" style="text-align:center; padding:30px; color:#888;">Haz clic en "Actualizar" o abre la pestaña para cargar registros...</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }

    async cargarEventos() {
        const tbody = document.getElementById('aud-tbody');
        const user = window.appLogin ? window.appLogin.obtenerUsuarioActual() : null;
        if (!user || user.rol !== 'SUPER_ADMIN') return;

        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:30px; color:#ffb74d;">⏳ Cargando historial de auditoría...</td></tr>`;
        }

        try {
            const res = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'obtener_auditoria',
                    adminCorreo: user.correo,
                    adminHash: user.tokenHash
                })
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || 'No se pudo leer la auditoría.');

            this.eventos = data.eventos || [];
            this.actualizarSelectUsuarios();
            this.filtrarYRenderizar();
        } catch (err) {
            if (tbody) {
                tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:30px; color:#ff5252;">❌ ${err.message}</td></tr>`;
            }
        }
    }

    actualizarSelectUsuarios() {
        const select = document.getElementById('aud-filtro-usuario');
        if (!select) return;
        const actual = select.value;
        const unicos = [...new Set(this.eventos.map(e => e.usuario).filter(Boolean))].sort();
        select.innerHTML = '<option value="TODOS">👤 Todos los usuarios</option>';
        unicos.forEach(u => {
            const opt = document.createElement('option');
            opt.value = u;
            opt.innerText = u;
            select.appendChild(opt);
        });
        if (unicos.includes(actual)) select.value = actual;
    }

    obtenerFiltrados() {
        const txt = (document.getElementById('aud-filtro-texto')?.value || '').toLowerCase().trim();
        const usr = document.getElementById('aud-filtro-usuario')?.value || 'TODOS';
        const mod = document.getElementById('aud-filtro-modulo')?.value || 'TODOS';

        return this.eventos.filter(ev => {
            if (usr !== 'TODOS' && ev.usuario !== usr) return false;
            if (mod !== 'TODOS' && ev.modulo !== mod) return false;
            if (txt) {
                const combo = `${ev.fecha} ${ev.usuario} ${ev.correo} ${ev.modulo} ${ev.accion} ${ev.identificador} ${ev.detalle}`.toLowerCase();
                if (!combo.includes(txt)) return false;
            }
            return true;
        });
    }

    claseBadgeModulo(modulo) {
        const m = String(modulo || '').toLowerCase();
        if (m.includes('stock')) return 'badge-aud-stock';
        if (m.includes('soporte')) return 'badge-aud-soporte';
        if (m.includes('satelital')) return 'badge-aud-satelitales';
        if (m.includes('jasper')) return 'badge-aud-jasper';
        if (m.includes('correo')) return 'badge-aud-correos';
        if (m.includes('usuario')) return 'badge-aud-usuarios';
        return 'badge-aud-sesion';
    }

    filtrarYRenderizar() {
        const tbody = document.getElementById('aud-tbody');
        if (!tbody) return;

        const filtrados = this.obtenerFiltrados();
        document.getElementById('aud-stat-total').innerText = filtrados.length;
        document.getElementById('aud-stat-sms').innerText = filtrados.filter(e => e.accion === 'ENVIAR_COMANDO_SMS').length;
        document.getElementById('aud-stat-movs').innerText = filtrados.filter(e => e.accion.startsWith('MOVER_') || e.accion.startsWith('DEVOLVER_')).length;

        if (filtrados.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:30px; color:#888;">No hay registros que coincidan con el filtro.</td></tr>`;
            return;
        }

        tbody.innerHTML = filtrados.map(ev => `
            <tr>
                <td style="color:#aaa; white-space:nowrap;">${ev.fecha}</td>
                <td><strong style="color:#fff;">${ev.usuario}</strong><br><small style="color:#777;">${ev.correo}</small></td>
                <td><span class="badge-aud ${this.claseBadgeModulo(ev.modulo)}">${ev.modulo}</span></td>
                <td style="font-family:monospace; color:#ffb74d; font-size:0.78rem;">${ev.accion}</td>
                <td style="font-family:monospace; color:#90caf9;">${ev.identificador}</td>
                <td style="color:#ddd;">${ev.detalle}</td>
            </tr>
        `).join('');
    }

    exportarExcel() {
        const filtrados = this.obtenerFiltrados();
        if (filtrados.length === 0) {
            alert("No hay registros visibles para exportar.");
            return;
        }
        const filas = filtrados.map(e => ({
            "Fecha y Hora": e.fecha,
            "Usuario": e.usuario,
            "Correo": e.correo,
            "Módulo": e.modulo,
            "Acción": e.accion,
            "Identificador": e.identificador,
            "Detalle": e.detalle
        }));
        const hoja = XLSX.utils.json_to_sheet(filas);
        const libro = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(libro, hoja, "Auditoria_PUK");
        XLSX.writeFile(libro, `Auditoria_PUK_${new Date().toISOString().slice(0, 10)}.xlsx`);
    }
}
