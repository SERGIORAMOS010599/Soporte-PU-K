// js/puk-chat.js

class ChatFlotantePUK {
    constructor() {
        this.urlAppsScript = 'https://script.google.com/macros/s/AKfycbxechSb9x2TtDrI_E8egBEkGjZOOFGMXNl5UiBjB9s8n_hJwH6qGHe5aEMMENaEO39H/exec';
        this.adjuntosPUK = [];
        this.correoPendiente = null;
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

    async confirmarEnvioCorreo(btn) {
        if (!this.correoPendiente) return;

        const datosAEnviar = { ...this.correoPendiente };
        this.correoPendiente = null;

        const cajaBotones = btn.parentElement;
        if (cajaBotones) {
            cajaBotones.innerHTML = '<span style="color: #ffb74d; font-size: 0.8rem;">⏳ Enviando correo con adjuntos...</span>';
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
