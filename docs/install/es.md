# Instalar Agent Hub

Agent Hub te permite gestionar tus propios agentes de IA y hablar con ellos desde cualquier dispositivo. Esta guía lo instala en Windows. Al final hay una parte corta para Linux.

Necesitas:

- Un ordenador con Windows 10 u 11.
- Conexión a internet.
- Unos 5 minutos.
- No hacen falta permisos de administrador.

## 1. Abre PowerShell

PowerShell es una ventana donde pegas una línea. Pulsa la tecla Windows, escribe `PowerShell` y pulsa Intro. No elijas «Ejecutar como administrador».

![El menú Inicio con PowerShell escrito en el buscador](pictures/start-menu.svg)

## 2. Pega la línea

Copia esta línea. Selecciona la línea de abajo y pulsa Ctrl y C.

```
irm https://github.com/guplem/AgentHub/releases/latest/download/install.ps1 | iex
```

Haz clic dentro de la ventana de PowerShell. Pulsa Ctrl y V. Si no aparece nada, pulsa el botón derecho una vez. La línea aparece. Pulsa Intro.

![PowerShell con la línea de instalación pegada](pictures/powershell-paste.svg)

## 3. Qué verás

PowerShell escribe unas líneas. Se ven así:

![PowerShell con las líneas de la instalación y el aviso de que todo está listo](pictures/powershell-done.svg)

La ventana muestra estas líneas en el idioma de Windows.

Cuando leas «Agent Hub está listo», el navegador abre Agent Hub. La preparación sigue allí, paso a paso. Puedes cerrar la ventana de PowerShell.

![El navegador con Agent Hub](pictures/browser.svg)

## Notas de seguridad

- Windows normalmente no muestra ningún aviso con esta instalación. Si Windows avisa de todos modos, haz clic en «Más información» y luego en «Ejecutar de todas formas».
- Tu antivirus puede revisar el programa nuevo un rato la primera vez. Entonces el arranque puede tardar un minuto. Espera.
- Si tu antivirus lo bloquea, permite `agenthub.exe` en el antivirus y vuelve a ejecutar la línea.

## Si algo falla

Cada mensaje de abajo detiene la instalación. No queda nada a medias que limpiar.

| Mensaje | Qué hacer |
| --- | --- |
| La descarga no ha funcionado. Comprueba la conexión a internet y vuelve a ejecutar la misma línea. | Comprueba tu internet. Luego pega la misma línea otra vez. |
| La descarga ha llegado dañada, así que no se ha instalado nada. Vuelve a ejecutar la misma línea. | Pega la misma línea otra vez. |
| La versión publicada no incluye el programa para Windows. Vuelve a probar más tarde. | Espera un rato y vuelve a intentarlo. |
| Agent Hub solo funciona en Windows 10 u 11 de 64 bits. | Este ordenador no puede usar Agent Hub. |
| Agent Hub está instalado, pero no ha arrancado. Reinicia el ordenador: arranca al iniciar sesión. | Reinicia el ordenador. Agent Hub arranca al iniciar sesión. |
| La instalación se ha detenido: ... Vuelve a ejecutar la misma línea. Si se detiene otra vez, mira la guía de instalación. | Pega la misma línea otra vez. Si se detiene otra vez, lee esta guía. |

Si se detiene otra vez, vuelve a esta guía.

### Agent Hub no se abre

1. Busca el icono de Agent Hub junto al reloj. Mira «El icono de la bandeja» más abajo. Haz clic en él. O haz clic derecho y elige «Abrir Agent Hub».
2. O escribe `http://127.0.0.1:7460` en el navegador. El número puede ser otro si un programa usa el 7460. Pasa el ratón por el icono para ver el correcto, o ejecuta `agenthub status` en PowerShell.

## El icono de la bandeja

Agent Hub sigue funcionando en segundo plano. Su icono está junto al reloj, en el extremo derecho de la barra de tareas. Puede esconderse tras la flecha pequeña «^». Haz clic en la flecha para verlo.

![El icono de la bandeja junto al reloj, sus colores y su menú](pictures/tray.svg)

Los colores:

- Verde azulado: en marcha. El texto dice «Agent Hub: Listo. Haz clic para abrir».
- Verde azulado con un punto azul: un agente está trabajando.
- Verde azulado con un punto naranja: un agente te necesita. El texto dice «Agent Hub: Un agente te necesita. Haz clic para abrir».
- Rojo con «!» en el globo: hay un problema. Pasa el ratón por el icono para leerlo. Dice el siguiente paso, por ejemplo «Agent Hub: No responde. Clic derecho, Reiniciar».
- Gris: arrancando o detenido.

Haz clic izquierdo en el icono para abrir Agent Hub. Haz clic derecho para abrir el menú:

- **Abrir Agent Hub**: abre la página en el navegador.
- **Usar otra dirección**: aparece cuando otro programa usa la dirección. Haz clic para elegir una libre.
- **Reiniciar**: detiene Agent Hub y lo arranca otra vez.
- **Cerrar Agent Hub**: detiene Agent Hub. Vuelve a arrancar cuando inicies sesión en Windows.

## Desinstalar

Abre PowerShell como en el paso 1 y pega esta línea:

```
irm https://github.com/guplem/AgentHub/releases/latest/download/uninstall.ps1 | iex
```

Hace dos preguntas. Escribe `s` y pulsa Intro para decir que sí, o `n` para decir que no.

1. «¿Quitar Agent Hub de este ordenador? (s/n)» Sí quita el programa.
2. «¿Borrar también tus ajustes y chats de Agent Hub? Tus carpetas de agentes se quedan donde están. (s/n)» Con sí se borran. Con no se conservan, y una instalación futura los encontrará.

Tus carpetas de agentes siempre se quedan donde están.

## Linux

Abre una terminal y pega:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
```

Para desinstalar:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/uninstall.sh | sh
```

Otros idiomas: [English](en.md), [Català](ca.md).
