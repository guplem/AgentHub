# Instal·lació d'Agent Hub

Agent Hub et permet gestionar els teus propis agents d'IA i parlar-hi des de qualsevol dispositiu. Aquesta guia l'instal·la a Windows. Al final hi ha una part curta per a Linux.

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

PowerShell escriu unes quantes línies. Es veuen així:

![PowerShell amb les línies de la instal·lació i l'avís que tot està a punt](pictures/powershell-done.svg)

La finestra mostra aquestes línies en l'idioma de Windows.

Quan llegeixis "Agent Hub està a punt", el navegador obre Agent Hub. La preparació continua allà, pas a pas. Pots tancar la finestra de PowerShell.

![El navegador amb Agent Hub](pictures/browser.svg)

## Notes de seguretat

- Windows normalment no mostra cap avís amb aquesta instal·lació. Si Windows avisa igualment, fes clic a Més informació i després a Executa igualment.
- El teu antivirus pot revisar el programa nou una estona la primera vegada. Llavors l'engegada pot trigar un minut. Espera.
- Si el teu antivirus el bloqueja, permet `agenthub.exe` a l'antivirus i torna a executar la línia.

## Si alguna cosa falla

Cada missatge de sota atura la instal·lació. No queda res a mitges per netejar.

| Missatge | Què fer |
| --- | --- |
| La baixada no ha funcionat. Comprova la connexió a internet i torna a executar la mateixa línia. | Comprova el teu internet. Després enganxa la mateixa línia un altre cop. |
| La baixada ha arribat malmesa, així que no s'ha instal·lat res. Torna a executar la mateixa línia. | Enganxa la mateixa línia un altre cop. |
| La versió publicada no inclou el programa per a Windows. Torna-ho a provar més tard. | Espera una estona i prova-ho un altre cop. |
| Agent Hub només funciona a Windows 10 o 11 de 64 bits. | Aquest ordinador no pot fer servir Agent Hub. |
| Agent Hub està instal·lat, però no s'ha engegat. Reinicia l'ordinador: s'engega en iniciar sessió. | Reinicia l'ordinador. Agent Hub s'engega en iniciar sessió. |
| La instal·lació s'ha aturat: ... Torna a executar la mateixa línia. Si s'atura un altre cop, mira la guia d'instal·lació. | Enganxa la mateixa línia un altre cop. Si s'atura un altre cop, llegeix aquesta guia. |

Si s'atura un altre cop, torna a aquesta guia.

### Agent Hub no s'obre

1. Busca la icona d'Agent Hub al costat del rellotge. Mira "La icona de la safata" més avall. Fes-hi clic. O fes-hi clic dret i tria "Obre Agent Hub".
2. O escriu `http://127.0.0.1:7460` al navegador. El número pot ser un altre si un programa fa servir el 7460. Passa el ratolí per la icona per veure el correcte, o executa `agenthub status` a PowerShell.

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

Obre PowerShell com al pas 1 i enganxa aquesta línia:

```
irm https://github.com/guplem/AgentHub/releases/latest/download/uninstall.ps1 | iex
```

Fa dues preguntes. Escriu `s` i prem Retorn per dir que sí, o `n` per dir que no.

1. "Vols treure Agent Hub d'aquest ordinador? (s/n)" Si respons que sí, es treu el programa.
2. "Vols esborrar també els teus ajustos i xats d'Agent Hub? Les teves carpetes d'agents es queden on són. (s/n)" Si respons que sí, s'esborren. Si respons que no, es conserven, i una instal·lació futura els trobarà.

Les teves carpetes d'agents sempre es queden on són.

## Linux

Obre un terminal i enganxa:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/install.sh | sh
```

Per desinstal·lar:

```
curl -fsSL https://github.com/guplem/AgentHub/releases/latest/download/uninstall.sh | sh
```

Altres idiomes: [English](en.md), [Español](es.md).
