# Instalar Agent Hub

Agent Hub te permite gestionar tus propios agentes de IA y hablar con ellos desde cualquier dispositivo. Esta guía lo instala en Windows. Si tienes un Mac, ve a [Mac, en pruebas](#mac-en-pruebas). Al final hay una parte corta para Linux.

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

PowerShell primero descarga Agent Hub. Tarda uno o dos minutos y solo tienes que esperar, sin cerrar la ventana:

![PowerShell con la descarga en marcha](pictures/powershell-working.svg)

Después se ve así:

![PowerShell cuando Agent Hub está listo](pictures/powershell-done.svg)

La ventana muestra estas líneas en el idioma de Windows.

Cuando leas «¡Agent Hub está listo!», el navegador abre Agent Hub. La preparación sigue allí, paso a paso. Puedes cerrar la ventana de PowerShell. Otro día, busca «Agent Hub» en el menú Inicio.

![El navegador con Agent Hub](pictures/browser.svg)

## Notas de seguridad

- Windows normalmente no muestra ningún aviso con esta instalación. Si Windows avisa de todos modos, haz clic en «Más información» y luego en «Ejecutar de todas formas».
- Tu antivirus puede revisar el programa nuevo un rato la primera vez. Entonces el arranque puede tardar un minuto. Espera.
- Si tu antivirus lo bloquea, permite `agenthub.exe` en el antivirus y vuelve a ejecutar la línea.

## Si algo falla

La instalación se para con palabras tranquilas y dice qué hacer. Tus agentes y tus chats se quedan siempre como estaban.

| Mensaje | Qué hacer |
| --- | --- |
| Unas letras rojas, y nada de Agent Hub | Windows no ha podido traer la instalación. Comprueba tu conexión a internet. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| No se ha podido descargar. Puede que internet falle, o que algo lo bloquee. | Comprueba tu conexión a internet. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| La descarga se ha cortado antes de terminar. | Comprueba tu conexión a internet. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| El lugar donde se guarda Agent Hub no responde bien ahora mismo. No es cosa de tu ordenador. | Espera unos minutos. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| El archivo no ha llegado bien. Se ha descartado y no se ha instalado nada. | Copia otra vez la línea de la página web, pégala aquí y pulsa Intro. |
| No queda espacio en el disco de este ordenador. | Vacía la papelera o borra algo grande. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| Agent Hub está abierto, y antes hay que cerrarlo. | Haz clic derecho en su icono, junto al reloj, y elige Cerrar Agent Hub. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| Otro programa tiene cogido el archivo. Suele ser el antivirus, que mira primero los programas nuevos. | Espera dos minutos. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| Windows o el antivirus no ha dejado que Agent Hub se abra. | Si sale un aviso, permite Agent Hub. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| Agent Hub está instalado, pero no ha arrancado. | Reinicia el ordenador. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| Agent Hub está instalado, pero otro programa usa su dirección. | Haz clic derecho en el icono de Agent Hub, junto al reloj, y elige Usar otra dirección. |
| Ha pasado algo inesperado. | Copia otra vez la línea de la página web, pégala aquí y pulsa Intro. |
| Agent Hub necesita Windows 10 u 11 de 64 bits, y este ordenador tiene otro sistema. | Este ordenador no puede usar Agent Hub. |

Si se detiene otra vez, vuelve a esta guía. Envía la línea gris del final, «Si pides ayuda», a alguien que sepa de ordenadores.

### Agent Hub no se abre

1. Busca «Agent Hub» en el menú Inicio y ábrelo. Si algo falla, te dice qué pasa y te da el botón para arreglarlo.
2. O busca el icono de Agent Hub junto al reloj. Mira «El icono de la bandeja» más abajo. Haz clic en él. O haz clic derecho y elige «Abrir Agent Hub».
3. O escribe `http://127.0.0.1:7460` en el navegador. El número puede ser otro si un programa usa el 7460. Pasa el ratón por el icono para ver el correcto, o ejecuta `agenthub status` en PowerShell.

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

1. Abre el menú Inicio y entra en **Configuración**, **Aplicaciones**, **Aplicaciones instaladas**. En Windows 10, lo último se llama **Aplicaciones y características**.
2. Busca **Agent Hub** y elige **Desinstalar**. En Windows 11 está en el menú de los tres puntos. En Windows 10, haz clic antes en el nombre.
3. Se abre una ventana que hace dos preguntas. Escribe `s` y pulsa Intro para decir que sí, o `n` para decir que no.

Las preguntas:

1. «¿Quitar Agent Hub de este ordenador? (s/n)» Sí quita el programa.
2. «¿Borrar también tus ajustes y chats de Agent Hub, y sus copias diarias en este ordenador? Tus carpetas de agentes se quedan donde están. (s/n)» Con sí se borran. Con no se conservan, y una instalación futura los encontrará.

Tus carpetas de agentes siempre se quedan donde están.

Si Agent Hub no sale en esa lista, abre PowerShell como en el paso 1 y pega esta línea. Pregunta lo mismo.

```
irm https://github.com/guplem/AgentHub/releases/latest/download/uninstall.ps1 | iex
```

## Mac, en pruebas

Las pruebas automáticas han usado Agent Hub en Macs de verdad, pero todavía no lo ha probado ninguna persona. Puede que algo falle. Si pasa, avísanos en los [issues](https://github.com/guplem/AgentHub/issues).

Necesitas:

- Un Mac con macOS 13 o más nuevo, con chip de Apple o de Intel. Para ver cuál tienes, abre el menú Apple, arriba a la izquierda, y elige «Acerca de este Mac».
- Conexión a internet.
- Unos 5 minutos.
- No hace falta la contraseña de administrador.

### 1. Abre Terminal

Terminal es una ventana donde pegas una línea. Todos los Mac la tienen. Pulsa Comando y la barra espaciadora. Se abre un buscador. Escribe `Terminal` y pulsa Intro. Comando es la tecla con el signo ⌘, junto a la barra espaciadora.

![El buscador de un Mac con Terminal escrito](pictures/spotlight.svg)

### 2. Pega la línea en tu Mac

Copia esta línea. Selecciona la línea de abajo y pulsa Comando y C.

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
```

Haz clic dentro de la ventana de Terminal. Pulsa Comando y V. La línea aparece. Pulsa Intro. La ventana puede ser blanca o negra.

![Terminal con la línea de instalación pegada](pictures/terminal-paste.svg)

Un Mac reciente puede decir «Acción de pegar bloqueada por la presencia de posible software malicioso». Puede decirlo de cualquier línea que copies de una página web, por si te la ha mandado un desconocido. Comprueba que has copiado la línea de arriba, con `github.com/guplem/AgentHub` dentro. Si te fías de ella, pulsa «Pegar de todos modos».

### 3. Qué verás en tu Mac

Terminal primero descarga Agent Hub. Tarda uno o dos minutos y solo tienes que esperar, sin cerrar la ventana:

![Terminal con la descarga en marcha](pictures/terminal-working.svg)

Después se ve así:

![Terminal cuando Agent Hub está listo](pictures/terminal-done.svg)

La ventana muestra estas líneas en el idioma de tu Mac.

Cuando leas «¡Agent Hub está listo!», el navegador abre Agent Hub. La preparación sigue allí, paso a paso. Puedes cerrar Terminal. Otro día, pulsa Comando y la barra espaciadora, escribe `Agent Hub` y pulsa Intro. También está en la carpeta Aplicaciones (o «Applications») que hay dentro de tu carpeta de inicio.

![El navegador con Agent Hub](pictures/browser.svg)

### Qué puede preguntar tu Mac

- Tu Mac puede avisar de que ha añadido `agenthub` en segundo plano. Es Agent Hub. Déjalo activado, para que arranque al iniciar sesión.
- Tu Mac puede preguntar si `agenthub` puede abrir una carpeta, como Documentos. Pulsa Permitir: ahí viven tus agentes.
- ¿Has dicho que no? Abre Ajustes del Sistema, luego Privacidad y seguridad, y luego Archivos y carpetas. Busca `agenthub` y activa la carpeta.

### Si algo falla en tu Mac

La instalación se para con palabras tranquilas y dice qué hacer. Tus agentes y tus chats se quedan siempre como estaban.

| Mensaje | Qué hacer |
| --- | --- |
| Una línea que empieza por `curl:`, y nada de Agent Hub | Tu Mac no ha podido traer la instalación. Comprueba tu conexión a internet. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| No se ha podido descargar. Puede que internet falle, o que algo lo bloquee. | Comprueba tu conexión a internet. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| La descarga se ha cortado antes de terminar. | Comprueba tu conexión a internet. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| El lugar donde se guarda Agent Hub no responde bien ahora mismo. No es cosa de tu ordenador. | Espera unos minutos. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| El archivo no ha llegado bien. Se ha descartado y no se ha instalado nada. | Copia otra vez la línea de la página web, pégala aquí y pulsa Intro. |
| No queda espacio en el disco de este ordenador. | Vacía la papelera o borra algo grande. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| Agent Hub está abierto, y antes hay que cerrarlo. | Reinicia el ordenador. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| Agent Hub está instalado, pero no ha arrancado. | Reinicia el ordenador. Luego copia la línea de la página web, pégala aquí y pulsa Intro. |
| Agent Hub está instalado, pero otro programa usa su dirección. | Cierra ese programa, o escribe esto aquí: ~/.local/bin/agenthub port next |
| Ha pasado algo inesperado. | Copia otra vez la línea de la página web, pégala aquí y pulsa Intro. |
| La última versión de Agent Hub todavía no tiene archivo para Mac. No es cosa de tu ordenador. | Vuelve a intentarlo dentro de unos días: copia la línea de la página web, pégala aquí y pulsa Intro. |
| Agent Hub necesita macOS 13 o más nuevo, y este Mac tiene uno anterior. | Actualiza macOS, si tu Mac te lo ofrece: Ajustes del Sistema, General, Actualización de software. Si no, este Mac no puede usar Agent Hub. |

Si se detiene otra vez, vuelve a esta guía. Envía la línea gris del final, «Si pides ayuda», a alguien que sepa de ordenadores.

Si Agent Hub no se abre:

1. Pulsa Comando y la barra espaciadora, escribe `Agent Hub` y pulsa Intro. Si algo falla, te dice qué pasa y te da el botón para arreglarlo.
2. O haz clic en su icono de la barra de menús y elige «Abrir Agent Hub».
3. O escribe `http://127.0.0.1:7460` en el navegador. El número puede ser otro si un programa usa el 7460. Para ver el correcto, ejecuta `~/.local/bin/agenthub status` en Terminal.

### El icono de la barra de menús

Agent Hub sigue funcionando en segundo plano. Su icono está en la barra de menús, arriba a la derecha de la pantalla. Haz clic en él para abrir su menú.

![El icono de la barra de menús, sus colores y su menú](pictures/menu-bar.svg)

La primera línea del menú dice cómo está, por ejemplo «Agent Hub: Listo». Los colores dicen lo mismo:

- Verde azulado: en marcha.
- Verde azulado con un punto azul: un agente está trabajando.
- Verde azulado con un punto naranja: un agente te necesita.
- Con «!» en el globo: hay un problema. La primera línea del menú dice cuál.
- Gris: arrancando o detenido.

El menú:

- **Abrir Agent Hub**: abre la página en el navegador.
- **Usar otra dirección**: aparece cuando otro programa usa la dirección. Haz clic para elegir una libre.
- **Reiniciar**: detiene Agent Hub y lo arranca otra vez.
- **Cerrar Agent Hub**: detiene Agent Hub. Vuelve a arrancar cuando inicies sesión en tu Mac.

Un portátil se duerme cuando cierras la tapa, y entonces tus agentes esperan. Para usarlos desde el móvil, activa «Mantener este ordenador despierto» en Agent Hub, en Ajustes, «Este ordenador». Luego deja la tapa abierta.

### Desinstalarlo de tu Mac

Abre Terminal como en el paso 1 y pega esta línea:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/uninstall.sh | sh
```

Hace dos preguntas. Escribe `s` y pulsa Intro para decir que sí, o `n` para decir que no.

1. «¿Quitar Agent Hub de este ordenador? (s/n)» Sí quita el programa.
2. «¿Borrar también tus ajustes y chats de Agent Hub, y sus copias diarias en este ordenador? Tus carpetas de agentes se quedan donde están. (s/n)» Con sí se borran. Con no se conservan, y una instalación futura los encontrará.

Tus carpetas de agentes siempre se quedan donde están.

## Linux

Abre una terminal y pega:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
```

Agent Hub arranca al iniciar sesión. En algunos sistemas se para al cerrar la sesión del ordenador.

Para escribir `agenthub` en la terminal, la carpeta `~/.local/bin` tiene que estar en tu `PATH`. Si no está, ejecuta `export PATH="$HOME/.local/bin:$PATH"`.

Para desinstalar:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/uninstall.sh | sh
```

Otros idiomas: [English](en.md), [Català](ca.md).
