# Instal·lació d'Agent Hub

Agent Hub et permet gestionar els teus propis agents d'IA i parlar-hi des de qualsevol dispositiu. Aquesta guia l'instal·la a Windows. Si tens un Mac, ves a [Mac, en proves](#mac-en-proves). Al final hi ha una part curta per a Linux.

Necessites:

- Un ordinador amb Windows 10 o 11.
- Connexió a internet.
- Uns 5 minuts.
- No calen permisos d'administrador.

## 1. Obre PowerShell

PowerShell és una finestra on enganxes una línia. Prem la tecla Windows, escriu `PowerShell` i prem Retorn. No triïs "Executa com a administrador".

![El menú Inici amb PowerShell escrit al cercador](pictures/start-menu.svg)

## 2. Enganxa la línia

Copia aquesta línia. Selecciona la línia de sota i prem Ctrl i C.

```
irm https://github.com/guplem/AgentHub/releases/latest/download/install.ps1 | iex
```

Fes clic dins la finestra de PowerShell. Prem Ctrl i V. Si no apareix res, prem el botó dret una vegada. La línia apareix. Prem Retorn.

![PowerShell amb la línia d'instal·lació enganxada](pictures/powershell-paste.svg)

## 3. Què veuràs

PowerShell primer baixa Agent Hub. Triga un o dos minuts i només has d'esperar, sense tancar la finestra:

![PowerShell amb la baixada en marxa](pictures/powershell-working.svg)

Després es veu així:

![PowerShell quan Agent Hub ja està a punt](pictures/powershell-done.svg)

La finestra mostra aquestes línies en l'idioma de Windows.

Quan llegeixis "Agent Hub ja està a punt!", el navegador obre Agent Hub. La preparació continua allà, pas a pas. Pots tancar la finestra de PowerShell. Un altre dia, busca "Agent Hub" al menú Inici.

![El navegador amb Agent Hub](pictures/browser.svg)

## Notes de seguretat

- Windows normalment no mostra cap avís amb aquesta instal·lació. Si Windows avisa igualment, fes clic a Més informació i després a Executa igualment.
- El teu antivirus pot revisar el programa nou una estona la primera vegada. Llavors l'engegada pot trigar un minut. Espera.
- Si el teu antivirus el bloqueja, permet `agenthub.exe` a l'antivirus i torna a executar la línia.

## Si alguna cosa falla

La instal·lació s'atura amb paraules tranquil·les i diu què has de fer. Els teus agents i els teus xats es queden sempre com estaven.

| Missatge | Què fer |
| --- | --- |
| Unes lletres vermelles, i res d'Agent Hub | Windows no ha pogut portar la instal·lació. Comprova la connexió a internet. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| No s'ha pogut baixar. Potser internet falla, o alguna cosa ho bloqueja. | Comprova la connexió a internet. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| La baixada s'ha tallat abans d'acabar. | Comprova la connexió a internet. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| El lloc on es guarda Agent Hub no respon bé ara mateix. No és cosa del teu ordinador. | Espera uns minuts. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| El fitxer no ha arribat bé. S'ha descartat i no s'ha instal·lat res. | Torna a copiar la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| No queda espai al disc d'aquest ordinador. | Buida la paperera o esborra alguna cosa grossa. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| Agent Hub és obert, i abans s'ha de tancar. | Fes clic dret a la seva icona, al costat del rellotge, i tria Tanca Agent Hub. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| Un altre programa té agafat el fitxer. Sovint és l'antivirus, que primer es mira els programes nous. | Espera dos minuts. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| Windows o l'antivirus no ha deixat que Agent Hub s'obri. | Si surt un avís, permet Agent Hub. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| Agent Hub està instal·lat, però no s'ha engegat. | Reinicia l'ordinador. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| Agent Hub està instal·lat, però un altre programa fa servir la seva adreça. | Fes clic dret a la icona d'Agent Hub, al costat del rellotge, i tria Fes servir una altra adreça. |
| Ha passat una cosa inesperada. | Torna a copiar la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| Agent Hub necessita Windows 10 o 11 de 64 bits, i aquest ordinador té un altre sistema. | Aquest ordinador no pot fer servir Agent Hub. |

Si s'atura un altre cop, torna a aquesta guia. Envia la línia grisa del final, "Si demanes ajuda", a algú que hi entengui d'ordinadors.

### Agent Hub no s'obre

1. Busca "Agent Hub" al menú Inici i obre'l. Si alguna cosa falla, et diu què passa i et dona el botó per arreglar-ho.
2. O busca la icona d'Agent Hub al costat del rellotge. Mira "La icona de la safata" més avall. Fes-hi clic. O fes-hi clic dret i tria "Obre Agent Hub".
3. O escriu `http://127.0.0.1:7460` al navegador. El número pot ser un altre si un programa fa servir el 7460. Passa el ratolí per la icona per veure el correcte, o executa `agenthub status` a PowerShell.

## La icona de la safata

Agent Hub continua funcionant en segon pla. La seva icona és al costat del rellotge, a l'extrem dret de la barra de tasques. Pot amagar-se darrere la fletxa petita "^". Fes clic a la fletxa per veure-la.

![La icona de la safata al costat del rellotge, els seus colors i el seu menú](pictures/tray.svg)

Els colors:

- Verd blavós: en marxa. El text diu "Agent Hub: A punt. Fes clic per obrir".
- Verd blavós amb un punt blau: un agent està treballant.
- Verd blavós amb un punt taronja: un agent et necessita. El text diu "Agent Hub: Un agent et necessita. Fes clic per obrir".
- Vermell amb "!" a la bafarada: hi ha un problema. Passa el ratolí per la icona per llegir-lo. Diu el pas següent, per exemple "Agent Hub: No respon. Clic dret, Reinicia".
- Gris: engegant-se o aturat.

Fes clic esquerre a la icona per obrir Agent Hub. Fes clic dret per obrir el menú:

- **Obre Agent Hub**: obre la pàgina al navegador.
- **Fes servir una altra adreça**: apareix quan un altre programa fa servir l'adreça. Fes-hi clic per triar-ne una de lliure.
- **Reinicia**: atura Agent Hub i el torna a engegar.
- **Tanca Agent Hub**: atura Agent Hub. Es torna a engegar quan iniciïs sessió a Windows.

## Desinstal·lació

1. Obre el menú Inici i entra a **Configuració**, **Aplicacions**, **Aplicacions instal·lades**. A Windows 10, l'última es diu **Aplicacions i característiques**.
2. Busca **Agent Hub** i tria **Desinstal·la**. A Windows 11 és al menú dels tres punts. A Windows 10, fes clic abans al nom.
3. S'obre una finestra que fa dues preguntes. Escriu `s` i prem Retorn per dir que sí, o `n` per dir que no.

Les preguntes:

1. "Vols treure Agent Hub d'aquest ordinador? (s/n)" Si respons que sí, es treu el programa.
2. "Vols esborrar també la teva configuració i els teus xats d'Agent Hub, i les seves còpies diàries en aquest ordinador? Les teves carpetes d'agents es queden on són. (s/n)" Si respons que sí, s'esborren. Si respons que no, es conserven, i una instal·lació futura els trobarà.

Les teves carpetes d'agents sempre es queden on són.

Si Agent Hub no surt en aquesta llista, obre PowerShell com al pas 1 i enganxa aquesta línia. Pregunta el mateix.

```
irm https://github.com/guplem/AgentHub/releases/latest/download/uninstall.ps1 | iex
```

## Mac, en proves

Les proves automàtiques han fet servir Agent Hub en Macs de debò, però encara no l'ha provat cap persona. Pot ser que alguna cosa falli. Si passa, avisa'ns als [issues](https://github.com/guplem/AgentHub/issues).

Necessites:

- Un Mac amb macOS 13 o més nou, amb xip d'Apple o d'Intel. Per veure quin tens, obre el menú Apple, a dalt a l'esquerra, i tria "Sobre aquest Mac".
- Connexió a internet.
- Uns 5 minuts.
- No cal la contrasenya d'administrador.

### 1. Obre el Terminal

El Terminal és una finestra on enganxes una línia. Tots els Mac el tenen. Prem Ordre i la barra d'espai. S'obre un cercador. Escriu `Terminal` i prem Retorn. Ordre és la tecla amb el signe ⌘, al costat de la barra d'espai.

![El cercador d'un Mac amb Terminal escrit](pictures/spotlight.svg)

### 2. Enganxa la línia al teu Mac

Copia aquesta línia. Selecciona la línia de sota i prem Ordre i C.

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
```

Fes clic dins la finestra del Terminal. Prem Ordre i V. La línia apareix. Prem Retorn. La finestra pot ser blanca o negra.

![El Terminal amb la línia d'instal·lació enganxada](pictures/terminal-paste.svg)

Un Mac recent pot avisar d'un possible programa maliciós i no deixar-te enganxar la línia. Ho pot dir de qualsevol línia que copiïs d'una pàgina web, per si te l'ha enviat algú que no coneixes. Comprova que has copiat la línia de dalt, amb `github.com/guplem/AgentHub` a dins. Si te'n fies, prem el botó per enganxar-la igualment.

### 3. Què veuràs al teu Mac

El Terminal primer baixa Agent Hub. Triga un o dos minuts i només has d'esperar, sense tancar la finestra:

![El Terminal amb la baixada en marxa](pictures/terminal-working.svg)

Després es veu així:

![El Terminal quan Agent Hub ja està a punt](pictures/terminal-done.svg)

La finestra mostra aquestes línies en l'idioma del teu Mac.

Quan llegeixis "Agent Hub ja està a punt!", el navegador obre Agent Hub. La preparació continua allà, pas a pas. Pots tancar el Terminal. Un altre dia, prem Ordre i la barra d'espai, escriu `Agent Hub` i prem Retorn. També és a la carpeta Aplicacions (o "Applications") que hi ha dins la teva carpeta d'inici.

![El navegador amb Agent Hub](pictures/browser.svg)

### Què pot preguntar el teu Mac

- El teu Mac pot avisar que ha afegit `agenthub` en segon pla. És Agent Hub. Deixa'l activat, perquè s'engegui en iniciar sessió.
- El teu Mac pot preguntar si `agenthub` pot obrir una carpeta, com ara Documents. Prem Permet: allà viuen els teus agents.
- Has dit que no? Obre Configuració del Sistema, després Privacitat i seguretat, i després Arxius i carpetes. Busca `agenthub` i activa la carpeta.

### Si alguna cosa falla al teu Mac

La instal·lació s'atura amb paraules tranquil·les i diu què has de fer. Els teus agents i els teus xats es queden sempre com estaven.

| Missatge | Què fer |
| --- | --- |
| Una línia que comença per `curl:`, i res d'Agent Hub | El teu Mac no ha pogut portar la instal·lació. Comprova la connexió a internet. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| No s'ha pogut baixar. Potser internet falla, o alguna cosa ho bloqueja. | Comprova la connexió a internet. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| La baixada s'ha tallat abans d'acabar. | Comprova la connexió a internet. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| El lloc on es guarda Agent Hub no respon bé ara mateix. No és cosa del teu ordinador. | Espera uns minuts. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| El fitxer no ha arribat bé. S'ha descartat i no s'ha instal·lat res. | Torna a copiar la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| No queda espai al disc d'aquest ordinador. | Buida la paperera o esborra alguna cosa grossa. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| Agent Hub és obert, i abans s'ha de tancar. | Reinicia l'ordinador. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| Agent Hub està instal·lat, però no s'ha engegat. | Reinicia l'ordinador. Després copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| Agent Hub està instal·lat, però un altre programa fa servir la seva adreça. | Tanca aquell programa, o escriu això aquí: ~/.local/bin/agenthub port next |
| Ha passat una cosa inesperada. | Torna a copiar la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| L'última versió d'Agent Hub encara no té fitxer per a Mac. No és cosa del teu ordinador. | Torna-ho a provar d'aquí a uns dies: copia la línia de la pàgina web, enganxa-la aquí i prem Retorn. |
| Agent Hub necessita macOS 13 o més nou, i aquest Mac en té un d'anterior. | Actualitza macOS, si el teu Mac t'ho ofereix: Configuració del Sistema, General, Actualització de programari. Si no, aquest Mac no pot fer servir Agent Hub. |

Si s'atura un altre cop, torna a aquesta guia. Envia la línia grisa del final, "Si demanes ajuda", a algú que hi entengui d'ordinadors.

Si Agent Hub no s'obre:

1. Prem Ordre i la barra d'espai, escriu `Agent Hub` i prem Retorn. Si alguna cosa falla, et diu què passa i et dona el botó per arreglar-ho.
2. O fes clic a la seva icona de la barra de menús i tria "Obre Agent Hub".
3. O escriu `http://127.0.0.1:7460` al navegador. El número pot ser un altre si un programa fa servir el 7460. Per veure el correcte, executa `~/.local/bin/agenthub status` al Terminal.

### La icona de la barra de menús

Agent Hub continua funcionant en segon pla. La seva icona és a la barra de menús, a dalt a la dreta de la pantalla. Fes-hi clic per obrir el seu menú.

![La icona de la barra de menús, els seus colors i el seu menú](pictures/menu-bar.svg)

La primera línia del menú diu com està, per exemple "Agent Hub: A punt". Els colors diuen el mateix:

- Verd blavós: en marxa.
- Verd blavós amb un punt blau: un agent està treballant.
- Verd blavós amb un punt taronja: un agent et necessita.
- Amb "!" a la bafarada: hi ha un problema. La primera línia del menú diu quin.
- Gris: engegant-se o aturat.

El menú:

- **Obre Agent Hub**: obre la pàgina al navegador.
- **Fes servir una altra adreça**: apareix quan un altre programa fa servir l'adreça. Fes-hi clic per triar-ne una de lliure.
- **Reinicia**: atura Agent Hub i el torna a engegar.
- **Tanca Agent Hub**: atura Agent Hub. Es torna a engegar quan iniciïs sessió al teu Mac.

Un portàtil s'adorm quan tanques la tapa, i llavors els teus agents s'esperen. Per fer-los servir des del mòbil, activa "Mantén aquest ordinador despert" a Agent Hub, a Configuració, "Aquest ordinador". Després deixa la tapa oberta.

### Desinstal·lar-lo del teu Mac

Obre el Terminal com al pas 1 i enganxa aquesta línia:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/uninstall.sh | sh
```

Fa dues preguntes. Escriu `s` i prem Retorn per dir que sí, o `n` per dir que no.

1. "Vols treure Agent Hub d'aquest ordinador? (s/n)" Si respons que sí, es treu el programa.
2. "Vols esborrar també la teva configuració i els teus xats d'Agent Hub, i les seves còpies diàries en aquest ordinador? Les teves carpetes d'agents es queden on són. (s/n)" Si respons que sí, s'esborren. Si respons que no, es conserven, i una instal·lació futura els trobarà.

Les teves carpetes d'agents sempre es queden on són.

## Linux

Obre un terminal i enganxa:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
```

Agent Hub s'engega en iniciar sessió. En alguns sistemes s'atura quan tanques la sessió de l'ordinador.

Per escriure `agenthub` al terminal, la carpeta `~/.local/bin` ha de ser al teu `PATH`. Si no hi és, executa `export PATH="$HOME/.local/bin:$PATH"`.

Per desinstal·lar:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/uninstall.sh | sh
```

Altres idiomes: [English](en.md), [Español](es.md).
