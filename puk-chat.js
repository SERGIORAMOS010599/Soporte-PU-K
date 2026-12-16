// js/puk-chat.js

class ChatFlotantePUK {
    constructor() {
        this.urlAppsScript = 'https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec';
        this.adjuntosPUK = [];
        this.correoPendiente = null;
        this.cacheReportes = {};
        this.inicializarDragAndDrop();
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
        if (panel) panel.classList.toggle('puk-oculto');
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

        if (window.appLogin) {
            window.appLogin.registrarEventoAuditoria(
                'Chat PU-K',
                'MENSAJE_CHAT_PUK',
                'Chat Flotante',
                mensajeUsuario.slice(0, 200)
            );
        }

        const adjuntosAEnviar = [...this.adjuntosPUK];
        this.limpiarAdjuntosPUK();

        let burbujaUsuario = mensajeUsuario;
        if (adjuntosAEnviar.length > 0) {
            const nombres = adjuntosAEnviar.map(a => a.nombre).join(', ');
            burbujaUsuario += `<div style="font-size: 0.75rem; color: #ffb74d; margin-top: 4px;">📎 ${nombres}</div>`;
        }
        this.agregarBurbujaChat(burbujaUsuario, 'puk-usuario');
        input.value = '';

        const textoEspera = adjuntosAEnviar.length > 0
            ? 'Procesando solicitud y preparando correo... 🐕'
            : 'Olfateando el inventario y revisando datos... 🐕';
        const idPensando = this.agregarBurbujaChat(textoEspera, 'puk-ia');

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

        try {
            const peticion = await fetch(this.urlAppsScript, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify({
                    mensaje: mensajeFinalParaIA,
                    adjuntos: adjuntosAEnviar
                })
            });
            const respuesta = await peticion.json();

            const burbujaPensando = document.getElementById(idPensando);
            if (burbujaPensando) burbujaPensando.remove();

            if (respuesta.success) {
                let textoHTML = respuesta.respuesta
                    .replace(/\n/g, '<br>')
                    .replace(/\*\*(.*?)\*\*/g, '<b style="color:#ffb74d;">$1</b>');

                if (respuesta.requiereConfirmacion && respuesta.datosCorreo) {
                    const idInputDest = 'puk-dest-' + Date.now();
                    this.correoPendiente = {
                        ...respuesta.datosCorreo,
                        adjuntos: adjuntosAEnviar,
                        idInputDest: idInputDest
                    };

                    const nombresAdjuntos = adjuntosAEnviar.length > 0
                        ? adjuntosAEnviar.map(a => a.nombre).join(', ')
                        : '<span style="color:#999;">Ninguno</span>';

                    const tarjetaConfirmacion = `
                        ${textoHTML}
                        <div style="margin-top: 10px; background: #161616; border: 1px solid #444; border-radius: 8px; padding: 10px; font-size: 0.8rem; color: #ddd;">
                            <div style="margin-bottom: 6px;">
                                <b style="color:#ffb74d;">Para:</b>
                                <input type="text" id="${idInputDest}" value="${respuesta.datosCorreo.destinatarios || ''}" placeholder="correo@cliente.com" style="width: 100%; margin-top: 3px; padding: 5px 8px; background: #111; border: 1px solid #555; color: #fff; border-radius: 4px; font-size: 0.78rem; box-sizing: border-box;">
                            </div>
                            <div style="margin-bottom: 4px;"><b style="color:#ffb74d;">Asunto:</b> ${respuesta.datosCorreo.asunto}</div>
                            <div style="margin-bottom: 8px;"><b style="color:#ffb74d;">Adjuntos:</b> 📎 ${nombresAdjuntos}</div>
                            <div style="background: #1f1f1f; border-left: 3px solid #ffb74d; padding: 8px; border-radius: 4px; white-space: pre-wrap; font-size: 0.78rem; color: #ccc; max-height: 180px; overflow-y: auto;">${respuesta.datosCorreo.cuerpo}</div>
                            <div class="puk-acciones-correo" style="display: flex; gap: 8px; margin-top: 10px;">
                                <button onclick="appPukChat.confirmarEnvioCorreo(this)" style="flex: 1; background: #00c853; color: #fff; border: none; padding: 7px; border-radius: 6px; cursor: pointer; font-weight: bold;">✅ Confirmar y Enviar</button>
                                <button onclick="appPukChat.cancelarEnvioCorreo(this)" style="flex: 1; background: #444; color: #fff; border: none; padding: 7px; border-radius: 6px; cursor: pointer; font-weight: bold;">❌ Cancelar</button>
                            </div>
                        </div>
                    `;
                    this.agregarBurbujaChat(tarjetaConfirmacion, 'puk-ia');
                } else {
                    let barraAcciones = '';
                    if (respuesta.textoCopiable || (respuesta.datosExcel && respuesta.datosExcel.length > 0)) {
                        const repId = 'rep-' + Date.now();
                        this.cacheReportes[repId] = {
                            textoCopiable: respuesta.textoCopiable || '',
                            datosExcel: respuesta.datosExcel || [],
                            nombreExcel: respuesta.nombreExcel || 'Reporte_Satelitales_PUK'
                        };

                        const btnCopiar = respuesta.textoCopiable
                            ? `<button onclick="appPukChat.copiarListadoPUK('${repId}', this)" style="flex: 1; background: #263238; color: #90caf9; border: 1px solid #42a5f5; padding: 6px 8px; border-radius: 6px; cursor: pointer; font-size: 0.75rem; font-weight: bold;">📋 Copiar listado</button>`
                            : '';
                        const btnExcel = (respuesta.datosExcel && respuesta.datosExcel.length > 0)
                            ? `<button onclick="appPukChat.descargarExcelPUK('${repId}')" style="flex: 1; background: #1b5e20; color: #fff; border: 1px solid #4caf50; padding: 6px 8px; border-radius: 6px; cursor: pointer; font-size: 0.75rem; font-weight: bold;">📥 Descargar Excel</button>`
                            : '';

                        barraAcciones = `<div style="display: flex; gap: 6px; margin-top: 10px; padding-top: 8px; border-top: 1px solid #333;">${btnCopiar}${btnExcel}</div>`;
                    }

                    this.agregarBurbujaChat(textoHTML + barraAcciones, 'puk-ia');
                }
            } else {
                this.agregarBurbujaChat("¡Grrr! Hubo un error al pensar: " + respuesta.error, 'puk-ia');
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
        if (!rep || !rep.datosExcel || rep.datosExcel.length === 0) return;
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

        const cajaBotones = btn.parentElement;
        if (cajaBotones) {
            cajaBotones.innerHTML = '<span style="color: #ffb74d; font-size: 0.8rem;">⏳ Enviando correo...</span>';
        }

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
                const textoHTML = respuesta.mensaje.replace(/\*\*(.*?)\*\*/g, '<b style="color:#ffb74d;">$1</b>');
                this.agregarBurbujaChat(textoHTML, 'puk-ia');
            } else {
                if (cajaBotones) cajaBotones.innerHTML = '<span style="color: #ff5252;">❌ Error al enviar</span>';
                this.agregarBurbujaChat("¡Grrr! No se pudo enviar el correo: " + respuesta.error, 'puk-ia');
            }
        } catch (error) {
            if (cajaBotones) cajaBotones.innerHTML = '<span style="color: #ff5252;">❌ Error de red</span>';
            this.agregarBurbujaChat("¡Grrr! Falló la conexión al intentar enviar el correo.", 'puk-ia');
            console.error(error);
        }
    }

    cancelarEnvioCorreo(btn) {
        this.correoPendiente = null;
        const cajaBotones = btn.parentElement;
        if (cajaBotones) {
            cajaBotones.innerHTML = '<span style="color: #999; font-style: italic;">❌ Envío cancelado</span>';
        }
        this.agregarBurbujaChat("Entendido, cancelé el envío. No se mandó ningún correo. 🐾", 'puk-ia');
    }

    agregarBurbujaChat(texto, clase) {
        const contenedor = document.getElementById('puk-mensajes');
        const div = document.createElement('div');
        div.className = `puk-mensaje ${clase}`;
        div.innerHTML = texto;

        const idUnico = 'msg-' + Date.now();
        div.id = idUnico;

        contenedor.appendChild(div);
        contenedor.scrollTop = contenedor.scrollHeight;

        return idUnico;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.appPukChat = new ChatFlotantePUK();
});
