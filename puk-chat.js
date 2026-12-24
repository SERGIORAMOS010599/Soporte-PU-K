// js/puk-chat.js

class ChatFlotantePUK {
    constructor() {
        this.inyectarEstilosChat();
        this.urlAppsScript = 'https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec';
        this.adjuntosPUK = [];
        this.correoPendiente = null;
        this.cacheReportes = {};
        this.contadorMensajes = 0;
        this.historialMaxMs = 24 * 60 * 60 * 1000; // 24 horas
        this.correoHistorialCargado = null;
        this.saludoInicialHTML = '';

        this.inicializarDragAndDrop();
        this.inicializarHistorial();
    }

    inyectarEstilosChat() {
        if (document.getElementById('puk-chat-estilos-fix')) return;
        const style = document.createElement('style');
        style.id = 'puk-chat-estilos-fix';
        style.textContent = `
            #puk-mensajes {
                overflow-x: hidden !important;
            }
            #puk-mensajes .puk-mensaje {
                box-sizing: border-box !important;
                min-width: 0 !important;
                overflow-wrap: break-word !important;
            }
            #puk-mensajes .puk-mensaje code {
                max-width: 100% !important;
                box-sizing: border-box !important;
                white-space: pre-wrap !important;
                overflow-wrap: anywhere !important;
                word-break: break-word !important;
                font-family: monospace !important;
                font-size: 0.78rem !important;
                line-height: 1.4 !important;
            }
        `;
        document.head.appendChild(style);
    }

    escaparHTML(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    inicializarHistorial() {
        const contenedor = document.getElementById('puk-mensajes');
        if (contenedor) {
            this.saludoInicialHTML = contenedor.innerHTML;
        }
        this.restaurarHistorialChat();
    }

    obtenerCorreoActual() {
        return String(window.appLogin?.obtenerUsuarioActual?.()?.correo || '')
            .toLowerCase()
            .trim();
    }

    obtenerClaveHistorialChat() {
        const correo = this.obtenerCorreoActual();
        if (!correo) return null;
        const limpio = correo.replace(/[^a-z0-9@._-]/g, '_');
        return `puk_chat_historial_v1_${limpio}`;
    }

    leerHistorialChat() {
        const key = this.obtenerClaveHistorialChat();
        if (!key) return [];
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return [];
            const lista = JSON.parse(raw);
            if (!Array.isArray(lista)) return [];

            const limiteMs = Date.now() - this.historialMaxMs;
            const vigentes = lista.filter(m => m && Number(m.ts) >= limiteMs);

            if (vigentes.length !== lista.length) {
                localStorage.setItem(key, JSON.stringify(vigentes));
            }
            return vigentes;
        } catch (e) {
            return [];
        }
    }

    limpiarTextoParaHistorial(html) {
        const tmp = document.createElement('div');
        tmp.innerHTML = String(html || '');
        tmp.querySelectorAll('button, input, .puk-acciones-correo, .puk-meta-ia').forEach(el => el.remove());
        tmp.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
        return (tmp.textContent || '')
            .replace(/⚡\s*Respondido desde la memoria aprobada de PU-K/gi, '')
            .replace(/🧠\s*Respuesta nueva de Gemini\s*\(pendiente de aprobación por Admin Supremo\)/gi, '')
            .replace(/\n{3,}/g, '\n\n')
            .trim()
            .slice(0, 1200);
    }

    obtenerHistorialParaIA(maxMensajes = 10, ventanaMs = 2 * 60 * 60 * 1000) {
        const limite = Date.now() - ventanaMs;
        return this.leerHistorialChat()
            .filter(m => m && Number(m.ts) >= limite && (m.clase === 'puk-usuario' || m.clase === 'puk-ia'))
            .slice(-maxMensajes)
            .map(m => ({
                rol: m.clase === 'puk-usuario' ? 'user' : 'model',
                texto: this.limpiarTextoParaHistorial(m.html)
            }))
            .filter(m =>
                m.texto !== '' &&
                !m.texto.startsWith('¡Grrr! No pude conectarme') &&
                !m.texto.startsWith('¡Grrr! Hubo un error al pensar') &&
                !m.texto.startsWith('¡Grrr! No se pudo enviar el correo') &&
                !m.texto.startsWith('¡Grrr! Falló la conexión')
            );
    }

    guardarListaHistorial(lista) {
        const key = this.obtenerClaveHistorialChat();
        if (!key) return;
        try {
            localStorage.setItem(key, JSON.stringify(lista.slice(-150)));
        } catch (e) {
            // Si localStorage se llena por reportes Excel grandes, conserva texto y botón copiar
            try {
                const compacta = lista.slice(-40).map(m => {
                    if (!m.meta || !m.meta.reporte) return m;
                    return {
                        ...m,
                        meta: {
                            ...m.meta,
                            reporte: {
                                textoCopiable: m.meta.reporte.textoCopiable || '',
                                datosExcel: [],
                                nombreExcel: m.meta.reporte.nombreExcel || 'Reporte_Satelitales_PUK'
                            }
                        }
                    };
                });
                localStorage.setItem(key, JSON.stringify(compacta));
            } catch (_) {}
        }
    }

    guardarMensajeHistorial(id, clase, html, meta = null) {
        if (!this.obtenerClaveHistorialChat()) return;
        const lista = this.leerHistorialChat();
        lista.push({
            id: id,
            clase: clase,
            html: html,
            meta: meta,
            ts: Date.now()
        });
        this.guardarListaHistorial(lista);
        this.asegurarBarraHistorial();
    }

    actualizarMensajeHistorial(idMsg, nuevoHTML) {
        if (!idMsg || !this.obtenerClaveHistorialChat()) return;
        const lista = this.leerHistorialChat();
        const idx = lista.findIndex(m => m.id === idMsg);
        if (idx === -1) return;
        lista[idx].html = nuevoHTML;
        this.guardarListaHistorial(lista);
    }

    asegurarBarraHistorial() {
        const contenedor = document.getElementById('puk-mensajes');
        if (!contenedor || document.getElementById('puk-historial-barra')) return;

        const barra = document.createElement('div');
        barra.id = 'puk-historial-barra';
        barra.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:4px 8px; margin-bottom:8px; font-size:0.7rem; color:#888; border-bottom:1px dashed #2e2e2e;';
        barra.innerHTML = `
            <span>🕒 Historial activo (últimas 24 h)</span>
            <button type="button" onclick="appPukChat.limpiarHistorialChat()" style="background:none; border:none; color:#ffb74d; cursor:pointer; font-size:0.7rem; font-weight:bold; padding:2px 4px;">🧹 Limpiar</button>
        `;
        contenedor.prepend(barra);
    }

    restaurarHistorialChat() {
        const contenedor = document.getElementById('puk-mensajes');
        const correo = this.obtenerCorreoActual();
        if (!contenedor || !correo) return;
        if (this.correoHistorialCargado === correo) return;

        this.correoHistorialCargado = correo;
        const historial = this.leerHistorialChat();
        if (historial.length === 0) return;

        contenedor.innerHTML = this.saludoInicialHTML;
        this.asegurarBarraHistorial();

        historial.forEach(item => {
            if (item.meta && item.meta.repId && item.meta.reporte) {
                this.cacheReportes[item.meta.repId] = item.meta.reporte;
            }

            const idCreado = this.agregarBurbujaChat(item.html, item.clase, {
                guardar: false,
                idForzado: item.id || null
            });

            // Si quedó un borrador de correo sin confirmar antes de recargar, desactivar botones viejos
            const el = idCreado ? document.getElementById(idCreado) : null;
            if (el) {
                const acciones = el.querySelector('.puk-acciones-correo');
                if (acciones && acciones.querySelector('button')) {
                    acciones.innerHTML = '<span style="color:#999; font-size:0.75rem; font-style:italic;">⚠️ Borrador previo a recarga (vuelve a pedirlo si deseas enviarlo).</span>';
                    el.querySelectorAll('input').forEach(inp => inp.setAttribute('readonly', 'readonly'));
                }
            }
        });

        contenedor.scrollTop = contenedor.scrollHeight;
    }

    limpiarHistorialChat() {
        if (!confirm('¿Borrar el historial del chat guardado en este navegador?')) return;
        const key = this.obtenerClaveHistorialChat();
        if (key) localStorage.removeItem(key);

        this.cacheReportes = {};
        this.correoPendiente = null;

        const contenedor = document.getElementById('puk-mensajes');
        if (contenedor) {
            contenedor.innerHTML = this.saludoInicialHTML;
            contenedor.scrollTop = 0;
        }
    }

    inicializarDragAndDrop() {
        const panel = document.getElementById('puk-panel-chat');
        if (!panel) return;

        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(evento => {
            panel.addEventListener(evento, (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
        });

        panel.addEventListener('dragover', () => {
            panel.style.outline = '2px dashed #ffb74d';
            panel.style.outlineOffset = '-4px';
        });

        panel.addEventListener('dragleave', (e) => {
            if (!panel.contains(e.relatedTarget)) {
                panel.style.outline = '';
            }
        });

        panel.addEventListener('drop', (e) => {
            panel.style.outline = '';
            const archivos = Array.from(e.dataTransfer.files);
            if (archivos.length > 0) {
                this.procesarArchivos(archivos);
            }
        });
    }

    toggleChatPUK() {
        const panel = document.getElementById('puk-panel-chat');
        if (!panel) return;
        panel.classList.toggle('puk-oculto');

        if (!panel.classList.contains('puk-oculto')) {
            this.restaurarHistorialChat();
            const contenedor = document.getElementById('puk-mensajes');
            if (contenedor) contenedor.scrollTop = contenedor.scrollHeight;
        }
    }

    manejarEnterChat(e) {
        if (e.key === 'Enter') {
            this.enviarMensajeChat();
        }
    }

    seleccionarAdjuntosPUK(input) {
        const archivos = Array.from(input.files);
        if (archivos.length > 0) {
            this.procesarArchivos(archivos);
        }
    }

    procesarArchivos(archivos) {
        const preview = document.getElementById('puk-adjuntos-preview');
        const texto = document.getElementById('puk-adjuntos-texto');

        archivos.forEach(archivo => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const base64Puro = e.target.result.split(',')[1];
                this.adjuntosPUK.push({
                    nombre: archivo.name,
                    tipo: archivo.type || 'application/pdf',
                    base64: base64Puro
                });
                if (preview && texto) {
                    texto.innerText = `📎 ${this.adjuntosPUK.length} archivo(s): ${this.adjuntosPUK.map(a => a.nombre).join(', ')}`;
                    preview.style.display = 'flex';
                }
            };
            reader.readAsDataURL(archivo);
        });
    }

    limpiarAdjuntosPUK() {
        this.adjuntosPUK = [];
        const input = document.getElementById('puk-archivo-input');
        const preview = document.getElementById('puk-adjuntos-preview');
        if (input) input.value = '';
        if (preview) preview.style.display = 'none';
    }

    async enviarMensajeChat() {
        const input = document.getElementById('puk-input-chat');
        if (!input) return;

        const mensajeUsuario = input.value.trim();
        if (!mensajeUsuario) return;

        // Asegura que el historial del usuario activo ya esté cargado antes de leer/agregar mensajes
        this.restaurarHistorialChat();

        if (window.appLogin) {
            window.appLogin.registrarEventoAuditoria(
                'Chat PU-K',
                'MENSAJE_CHAT_PUK',
                'Chat Flotante',
                mensajeUsuario.slice(0, 200)
            );
        }

        // Capturar historial ANTES de agregar la burbuja actual para no duplicar el último turno
        const historialParaIA = this.obtenerHistorialParaIA(10);
        const adjuntosAEnviar = [...this.adjuntosPUK];
        this.limpiarAdjuntosPUK();

        let burbujaUsuario = this.escaparHTML(mensajeUsuario).replace(/\n/g, '<br>');
        if (adjuntosAEnviar.length > 0) {
            const nombres = adjuntosAEnviar.map(a => this.escaparHTML(a.nombre)).join(', ');
            burbujaUsuario += `<div style="font-size: 0.75rem; color: #ffb74d; margin-top: 4px;">📎 ${nombres}</div>`;
        }
        this.agregarBurbujaChat(burbujaUsuario, 'puk-usuario');
        input.value = '';

        const textoEspera = adjuntosAEnviar.length > 0
            ? 'Procesando solicitud y preparando correo... 🐕'
            : 'Olfateando el inventario y revisando datos... 🐕';
        // Burbuja temporal: NO se guarda en localStorage
        const idPensando = this.agregarBurbujaChat(textoEspera, 'puk-ia', { guardar: false });

        const msgLower = mensajeUsuario.toLowerCase();
        const esCorreoProveedor = msgLower.includes('telcel') || msgLower.includes('syscom');
        let contextoOculto = "";

        if (!esCorreoProveedor && window.equipoEnPantallaMapon) {
            const eq = window.equipoEnPantallaMapon;
            const marca = eq['Device model'] || 'Desconocido';
            const estado = eq['Online status'] || 'Desconocido';
            const ultimoReporte = eq['Last data received'] || 'Desconocido';
            const imei = eq['IMEI'] || 'Desconocido';

            contextoOculto = `
                NOTA INTERNA PARA LA IA: El técnico está viendo actualmente un equipo en el dashboard de Mapon. 
                Aquí están los datos técnicos de ese equipo:
- Marca/Modelo: ${marca}
- Estado actual en Mapon: ${estado}
- Último reporte: ${ultimoReporte}
- IMEI: ${imei}
                
                Guía rápida de estados de Mapon para tu análisis:
- NODATA (NOGPS): El equipo tiene energía pero no recibe señal de satélite (GPS). Sugiere revisar la ubicación del vehículo (si está bajo techo), la posición de la antena o problemas con el módulo GPS.
- NODATA (INSTALL): Es un equipo nuevo que aún no ha reportado por primera vez o la instalación quedó inconclusa.
- NODATA (NOPOWER): El equipo perdió la alimentación eléctrica principal (batería desconectada, fusible fundido o cables cortados).
- OK: Funcionando correctamente.
- OK (NOGPS): Reporta datos pero sin posición válida.
                
                Si la pregunta del técnico ("${mensajeUsuario}") es sobre fallas, usa estos datos y la guía de estados para darle un diagnóstico preciso, sugiriendo comandos o revisiones físicas necesarias para ese modelo específico (${marca}). No menciones que leíste esta "Nota Interna", actúa como si lo supieras por contexto.
            `;
        }

        const mensajeFinalParaIA = contextoOculto
            ? contextoOculto + "\n\nPregunta del técnico: " + mensajeUsuario
            : mensajeUsuario;

        const usuarioActual = window.appLogin?.obtenerUsuarioActual?.() || {};

        try {
            const peticion = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    mensaje: mensajeFinalParaIA,
                    preguntaOriginal: mensajeUsuario,
                    historialChat: historialParaIA,
                    adjuntos: adjuntosAEnviar,
                    usuarioCorreo: usuarioActual.correo || '',
                    usuarioNombre: usuarioActual.nombre || ''
                })
            });
            const respuesta = await peticion.json();

            const burbujaPensando = document.getElementById(idPensando);
            if (burbujaPensando) burbujaPensando.remove();

            if (respuesta.success) {
                let textoHTML = String(respuesta.respuesta || '')
                    .replace(/\n/g, '<br>')
                    .replace(/\*\*(.*?)\*\*/g, '<b style="color:#ffb74d;">$1</b>');

                if (respuesta.requiereConfirmacion && respuesta.datosCorreo) {
                    const idInputDest = 'puk-dest-' + Date.now() + '-' + (++this.contadorMensajes);
                    const nombresAdjuntos = adjuntosAEnviar.length > 0
                        ? adjuntosAEnviar.map(a => this.escaparHTML(a.nombre)).join(', ')
                        : '<span style="color:#999;">Ninguno</span>';

                    const destEsc = this.escaparHTML(respuesta.datosCorreo.destinatarios || '');
                    const asuntoEsc = this.escaparHTML(respuesta.datosCorreo.asunto || '');
                    const cuerpoEsc = this.escaparHTML(respuesta.datosCorreo.cuerpo || '');

                    const tarjetaConfirmacion = `
                        ${textoHTML}
                        <div style="margin-top: 10px; background: #161616; border: 1px solid #444; border-radius: 8px; padding: 10px; font-size: 0.8rem; color: #ddd;">
                            <div style="margin-bottom: 6px;">
                                <b style="color:#ffb74d;">Para:</b>
                                <input type="text" id="${idInputDest}" value="${destEsc}" placeholder="correo@cliente.com" style="width: 100%; margin-top: 3px; padding: 5px 8px; background: #111; border: 1px solid #555; color: #fff; border-radius: 4px; font-size: 0.78rem; box-sizing: border-box;">
                            </div>
                            <div style="margin-bottom: 4px;"><b style="color:#ffb74d;">Asunto:</b> ${asuntoEsc}</div>
                            <div style="margin-bottom: 8px;"><b style="color:#ffb74d;">Adjuntos:</b> 📎 ${nombresAdjuntos}</div>
                            <div style="background: #1f1f1f; border-left: 3px solid #ffb74d; padding: 8px; border-radius: 4px; white-space: pre-wrap; font-size: 0.78rem; color: #ccc; max-height: 180px; overflow-y: auto;">${cuerpoEsc}</div>
                            <div class="puk-acciones-correo" style="display: flex; gap: 8px; margin-top: 10px;">
                                <button onclick="appPukChat.confirmarEnvioCorreo(this)" style="flex: 1; background: #00c853; color: #fff; border: none; padding: 7px; border-radius: 6px; cursor: pointer; font-weight: bold;">✅ Confirmar y Enviar</button>
                                <button onclick="appPukChat.cancelarEnvioCorreo(this)" style="flex: 1; background: #444; color: #fff; border: none; padding: 7px; border-radius: 6px; cursor: pointer; font-weight: bold;">❌ Cancelar</button>
                            </div>
                        </div>
                    `;
                    const idTarjeta = this.agregarBurbujaChat(tarjetaConfirmacion, 'puk-ia');
                    this.correoPendiente = {
                        ...respuesta.datosCorreo,
                        adjuntos: adjuntosAEnviar,
                        idInputDest: idInputDest,
                        idMsg: idTarjeta
                    };
                } else {
                    if (respuesta.origen === 'CEREBRO') {
                        textoHTML += `<div class="puk-meta-ia" style="margin-top:8px; font-size:0.72rem; color:#81c784;">⚡ Respondido desde la memoria aprobada de PU-K</div>`;
                    } else if (respuesta.origen === 'IA' && respuesta.pendienteAprobacion) {
                        textoHTML += `<div class="puk-meta-ia" style="margin-top:8px; font-size:0.72rem; color:#90caf9;">🧠 Respuesta nueva de Gemini (pendiente de aprobación por Admin Supremo)</div>`;
                    }

                    let barraAcciones = '';
                    let metaReporte = null;
                    if (respuesta.textoCopiable || (respuesta.datosExcel && respuesta.datosExcel.length > 0)) {
                        const repId = 'rep-' + Date.now() + '-' + (++this.contadorMensajes);
                        const reporte = {
                            textoCopiable: respuesta.textoCopiable || '',
                            datosExcel: respuesta.datosExcel || [],
                            nombreExcel: respuesta.nombreExcel || 'Reporte_Satelitales_PUK'
                        };
                        this.cacheReportes[repId] = reporte;
                        metaReporte = { repId: repId, reporte: reporte };

                        const btnCopiar = respuesta.textoCopiable
                            ? `<button onclick="appPukChat.copiarListadoPUK('${repId}', this)" style="flex: 1; background: #263238; color: #90caf9; border: 1px solid #42a5f5; padding: 6px 8px; border-radius: 6px; cursor: pointer; font-size: 0.75rem; font-weight: bold;">📋 Copiar listado</button>`
                            : '';
                        const btnExcel = (respuesta.datosExcel && respuesta.datosExcel.length > 0)
                            ? `<button onclick="appPukChat.descargarExcelPUK('${repId}')" style="flex: 1; background: #1b5e20; color: #fff; border: 1px solid #4caf50; padding: 6px 8px; border-radius: 6px; cursor: pointer; font-size: 0.75rem; font-weight: bold;">📥 Descargar Excel</button>`
                            : '';

                        barraAcciones = `<div style="display: flex; gap: 6px; margin-top: 10px; padding-top: 8px; border-top: 1px solid #333;">${btnCopiar}${btnExcel}</div>`;
                    }

                    this.agregarBurbujaChat(textoHTML + barraAcciones, 'puk-ia', { meta: metaReporte });
                }
            } else {
                this.agregarBurbujaChat("¡Grrr! Hubo un error al pensar: " + this.escaparHTML(respuesta.error), 'puk-ia');
            }
        } catch (error) {
            const burbujaPensando = document.getElementById(idPensando);
            if (burbujaPensando) burbujaPensando.remove();
            this.agregarBurbujaChat("¡Grrr! No pude conectarme con mi cerebro en la nube.", 'puk-ia');
            console.error(error);
        }
    }

    async copiarListadoPUK(repId, btn) {
        const rep = this.cacheReportes[repId];
        if (!rep || !rep.textoCopiable) return;
        try {
            await navigator.clipboard.writeText(rep.textoCopiable);
            if (btn) {
                const orig = btn.innerText;
                btn.innerText = '✅ Copiado';
                setTimeout(() => { btn.innerText = orig; }, 2000);
            }
        } catch (e) {
            alert('No se pudo copiar automáticamente al portapapeles.');
        }
    }

    descargarExcelPUK(repId) {
        const rep = this.cacheReportes[repId];
        if (!rep || !rep.datosExcel || rep.datosExcel.length === 0) {
            alert('⚠️ Este reporte ya no tiene datos descargables (si se llenó la caché local, vuelve a consultar el listado).');
            return;
        }
        if (typeof XLSX === 'undefined') {
            alert('⚠️ La librería XLSX no está cargada.');
            return;
        }
        try {
            const hoja = XLSX.utils.json_to_sheet(rep.datosExcel);
            const libro = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(libro, hoja, 'Satelitales');
            const fecha = new Date().toISOString().slice(0, 10);
            XLSX.writeFile(libro, `${rep.nombreExcel}_${fecha}.xlsx`);
        } catch (e) {
            alert('❌ Error al generar Excel: ' + e.message);
        }
    }

    async confirmarEnvioCorreo(btn) {
        if (!this.correoPendiente) return;

        const inputDest = this.correoPendiente.idInputDest
            ? document.getElementById(this.correoPendiente.idInputDest)
            : null;
        const destinatariosFinal = inputDest ? inputDest.value.trim() : this.correoPendiente.destinatarios;

        if (!destinatariosFinal) {
            alert('⚠️ Escribe al menos un correo destinatario en el campo "Para:" antes de enviar.');
            if (inputDest) inputDest.focus();
            return;
        }

        const datosAEnviar = { ...this.correoPendiente, destinatarios: destinatariosFinal };
        this.correoPendiente = null;

        if (inputDest) {
            inputDest.setAttribute('value', destinatariosFinal);
            inputDest.setAttribute('readonly', 'readonly');
        }

        const cajaBotones = btn.parentElement;
        if (cajaBotones) {
            cajaBotones.innerHTML = '<span style="color: #ffb74d; font-size: 0.8rem;">⏳ Enviando correo...</span>';
        }

        const sincronizarTarjeta = () => {
            if (!datosAEnviar.idMsg) return;
            const el = document.getElementById(datosAEnviar.idMsg);
            if (el) this.actualizarMensajeHistorial(datosAEnviar.idMsg, el.innerHTML);
        };

        try {
            const peticion = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    accion: 'enviar_correo_confirmado',
                    destinatarios: datosAEnviar.destinatarios,
                    usuarioCorreo: window.appLogin?.obtenerUsuarioActual()?.correo || '',
                    usuarioNombre: window.appLogin?.obtenerUsuarioActual()?.nombre || '',
                    asunto: datosAEnviar.asunto,
                    cuerpo: datosAEnviar.cuerpo,
                    adjuntos: datosAEnviar.adjuntos
                })
            });
            const respuesta = await peticion.json();

            if (respuesta.success) {
                if (cajaBotones) cajaBotones.innerHTML = '<span style="color: #00e676; font-weight: bold;">✅ Enviado</span>';
                sincronizarTarjeta();

                const textoHTML = String(respuesta.mensaje || '')
                    .replace(/\n/g, '<br>')
                    .replace(/\*\*(.*?)\*\*/g, '<b style="color:#ffb74d;">$1</b>');
                this.agregarBurbujaChat(textoHTML, 'puk-ia');
            } else {
                if (cajaBotones) cajaBotones.innerHTML = '<span style="color: #ff5252;">❌ Error al enviar</span>';
                sincronizarTarjeta();
                this.agregarBurbujaChat("¡Grrr! No se pudo enviar el correo: " + this.escaparHTML(respuesta.error), 'puk-ia');
            }
        } catch (error) {
            if (cajaBotones) cajaBotones.innerHTML = '<span style="color: #ff5252;">❌ Error de red</span>';
            sincronizarTarjeta();
            this.agregarBurbujaChat("¡Grrr! Falló la conexión al intentar enviar el correo.", 'puk-ia');
            console.error(error);
        }
    }

    cancelarEnvioCorreo(btn) {
        const idMsg = this.correoPendiente?.idMsg || null;
        const idInputDest = this.correoPendiente?.idInputDest || null;
        this.correoPendiente = null;

        if (idInputDest) {
            const inputDest = document.getElementById(idInputDest);
            if (inputDest) inputDest.setAttribute('readonly', 'readonly');
        }

        const cajaBotones = btn.parentElement;
        if (cajaBotones) {
            cajaBotones.innerHTML = '<span style="color: #999; font-style: italic;">❌ Envío cancelado</span>';
        }
        if (idMsg) {
            const el = document.getElementById(idMsg);
            if (el) this.actualizarMensajeHistorial(idMsg, el.innerHTML);
        }
        this.agregarBurbujaChat("Entendido, cancelé el envío. No se mandó ningún correo. 🐾", 'puk-ia');
    }

    agregarBurbujaChat(texto, clase, opciones = {}) {
        const contenedor = document.getElementById('puk-mensajes');
        if (!contenedor) return null;

        const { guardar = true, idForzado = null, meta = null } = opciones;
        const div = document.createElement('div');
        div.className = `puk-mensaje ${clase}`;
        div.innerHTML = texto;

        const idUnico = idForzado || ('msg-' + Date.now() + '-' + (++this.contadorMensajes));
        div.id = idUnico;

        contenedor.appendChild(div);
        contenedor.scrollTop = contenedor.scrollHeight;

        if (guardar) {
            this.guardarMensajeHistorial(idUnico, clase, texto, meta);
        }

        return idUnico;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.appPukChat = new ChatFlotantePUK();
});
