import { defineMessages } from "../i18n";

export const { t, rich } = defineMessages({
  "Copy to clipboard": [
    "Copier dans le presse-papiers",
    "In die Zwischenablage kopieren",
    "Copiar al portapapeles",
    "Copia negli appunti",
  ],
  "Use a wildcard for multiple sites on the same team": [
    "Utiliser un enregistrement générique pour plusieurs sites de la même équipe",
    "Einen Wildcard-Eintrag für mehrere Websites desselben Teams verwenden",
    "Usar un registro comodín para varios sitios del mismo equipo",
    "Usa un record DNS con carattere jolly per più siti dello stesso team",
  ],
  "This wildcard sends unmatched subdomains to xmit and leaves {host} unchanged. It can replace an existing wildcard. Exact DNS records take precedence.": [
    "Cet enregistrement générique dirige les sous-domaines sans correspondance vers xmit et laisse {host} inchangé. Il peut remplacer un enregistrement générique existant. Les enregistrements DNS correspondant au nom exact sont prioritaires.",
    "Dieser Wildcard-Eintrag leitet Subdomains ohne passenden DNS-Eintrag an xmit weiter und lässt {host} unverändert. Er kann einen vorhandenen Wildcard-Eintrag ersetzen. DNS-Einträge für den exakten Namen haben Vorrang.",
    "Este comodín dirige a xmit los subdominios sin coincidencias y deja {host} sin cambios. Puede reemplazar un comodín existente. Los registros DNS que coinciden con el nombre exacto tienen prioridad.",
    "Questo record jolly indirizza a xmit i sottodomini senza corrispondenze e lascia invariato {host}. Può sostituire un record jolly esistente. I record DNS per il nome esatto hanno la precedenza.",
  ],
  "Use DNS only, with proxying and CNAME flattening disabled.": [
    "Choisissez DNS uniquement et désactivez le proxy et l’aplatissement CNAME.",
    "Wähle „Nur DNS“ und deaktiviere den Proxy und CNAME-Flattening.",
    "Elige «Solo DNS» y desactiva el proxy y el aplanamiento de CNAME.",
    "Scegli «Solo DNS» e disattiva il proxy e il flattening CNAME.",
  ],
  "Wildcard DNS verified for team #{team}.": [
    "Enregistrement DNS générique vérifié pour l’équipe nº {team}.",
    "Wildcard-DNS-Eintrag für Team Nr. {team} bestätigt.",
    "Registro DNS comodín verificado para el equipo n.º {team}.",
    "Record DNS jolly verificato per il team n. {team}.",
  ],
  "Documentation": [
    "Documentation",
    "Dokumentation",
    "Documentación",
    "Documentazione",
  ],
  "Setup DNS": [
    "Configurer le DNS",
    "DNS einrichten",
    "Configurar el DNS",
    "Configurare il DNS",
  ],
  "Publish": ["Publier", "Veröffentlichen", "Publicar", "Pubblicare"],
  "Free subdomains don’t need any DNS changes.": [
    "Les sous-domaines gratuits ne nécessitent aucune modification du DNS.",
    "Für kostenlose Subdomains musst du keine DNS-Einstellungen ändern.",
    "Los subdominios gratuitos no requieren cambios en el DNS.",
    "I sottodomini gratuiti non richiedono modifiche al DNS.",
  ],
  "Site address {address}": [
    "Adresse du site : {address}",
    "Website-Adresse: {address}",
    "Dirección del sitio: {address}",
    "Indirizzo del sito: {address}",
  ],
  "Upload a ZIP": [
    "Envoyer un fichier ZIP",
    "ZIP-Datei hochladen",
    "Sube un archivo ZIP",
    "Carica un file ZIP",
  ],
  "Zip the folder containing {index} or its contents. Include the whole site, even when updating it. The ZIP can be up to 100 MB.":
    [
      "Compressez au format ZIP le dossier contenant {index} ou son contenu. Incluez tout le site, même pour une mise à jour. La taille du fichier ZIP est limitée à 100 Mo.",
      "Packe den Ordner mit {index} oder nur seinen Inhalt in eine ZIP-Datei. Sie muss auch bei Updates die gesamte Website enthalten und darf höchstens 100 MB groß sein.",
      "Comprime en un ZIP la carpeta que contiene {index} o su contenido. Incluye todo el sitio, incluso si solo lo estás actualizando. El ZIP puede ocupar hasta 100 MB.",
      "Comprimi in formato ZIP la cartella che contiene {index} o il suo contenuto. Includi l’intero sito anche per gli aggiornamenti. Il file ZIP può avere una dimensione massima di 100 MB.",
    ],
  "Choose a site address, then drop your ZIP into {upload}. This saves a private draft.":
    [
      "Choisissez une adresse pour le site, puis déposez votre fichier ZIP dans la zone « {upload} ». Un brouillon privé sera enregistré.",
      "Wähle eine Website-Adresse und ziehe deine ZIP-Datei in den Bereich {upload}. Dadurch wird ein privater Entwurf gespeichert.",
      "Elige una dirección para el sitio y suelta el archivo ZIP en la sección «{upload}». Se guardará un borrador privado.",
      "Scegli un indirizzo per il sito e trascina il file ZIP nell’area {upload}. xmit salverà una bozza privata.",
    ],
  "Click {preview} to check your pages and links. Return to xmit and click {launch} to replace the live site.":
    [
      "Cliquez sur {preview} pour vérifier vos pages et vos liens. Revenez sur xmit et cliquez sur {launch} pour remplacer le site en ligne.",
      "Klicke auf {preview}, um deine Seiten und Links zu überprüfen. Kehre zu xmit zurück und klicke auf {launch}, um die veröffentlichte Website zu ersetzen.",
      "Haz clic en {preview} para revisar las páginas y los enlaces. Vuelve a xmit y haz clic en {launch} para sustituir el sitio publicado.",
      "Fai clic su {preview} per controllare le pagine e i link. Torna su xmit e fai clic su {launch} per sostituire il sito online.",
    ],
  "Edit in the browser": [
    "Modifier dans le navigateur",
    "Im Browser bearbeiten",
    "Edita el sitio en el navegador",
    "Modifica nel browser",
  ],
  "Choose a site address, then click {editor}.": [
    "Choisissez une adresse pour le site, puis cliquez sur {editor}.",
    "Wähle eine Website-Adresse und klicke dann auf {editor}.",
    "Elige una dirección para el sitio y haz clic en {editor}.",
    "Scegli un indirizzo per il sito, poi fai clic su {editor}.",
  ],
  "Drop in a folder, edit existing files or start with a sample page.": [
    "Déposez un dossier, modifiez des fichiers existants ou commencez par une page d’exemple.",
    "Ziehe einen Ordner ins Fenster, bearbeite vorhandene Dateien oder beginne mit einer Beispielseite.",
    "Arrastra una carpeta, edita los archivos existentes o empieza con una página de ejemplo.",
    "Trascina una cartella, modifica i file esistenti o inizia con una pagina di esempio.",
  ],
  "Save your changes, click {preview} to check them and choose {launch} when you’re ready.":
    [
      "Enregistrez vos modifications, cliquez sur {preview} pour les vérifier, puis choisissez {launch} quand tout est prêt.",
      "Speichere deine Änderungen und klicke auf „{preview}“, um sie zu prüfen. Wähle „{launch}“, wenn alles passt.",
      "Guarda los cambios, haz clic en {preview} para revisarlos y elige {launch} cuando todo esté listo.",
      "Salva le modifiche, fai clic su {preview} per verificarle e scegli {launch} quando è tutto pronto.",
    ],
  "Set up Oncle Bob": [
    "Configurer Oncle Bob",
    "Oncle Bob einrichten",
    "Configura Oncle Bob",
    "Configura Oncle Bob",
  ],
  "Download Oncle Bob": [
    "Téléchargez Oncle Bob",
    "Lade Oncle Bob herunter",
    "Descarga Oncle Bob",
    "Scarica Oncle Bob",
  ],
  "{download}, then create a project or import your site folder.": [
    "{download}, puis créez un projet ou importez le dossier de votre site.",
    "{download} und erstelle dann ein Projekt oder importiere den Ordner deiner Website.",
    "{download}. Después, crea un proyecto o importa la carpeta de tu sitio.",
    "{download}, poi crea un progetto o importa la cartella del tuo sito.",
  ],
  "your site’s hostname": [
    "le nom d’hôte de votre site",
    "den Hostnamen deiner Website",
    "el nombre de host de tu sitio",
    "il nome host del tuo sito",
  ],
  "Under {launch}, add a target. Use {provider} as the hosting provider and {host} as the domain.":
    [
      "Dans l’onglet {launch}, ajoutez une cible. Indiquez {provider} comme hébergeur et {host} comme domaine.",
      "Füge unter {launch} ein Ziel hinzu. Gib {provider} als Hostinganbieter und {host} als Domain an.",
      "En {launch}, añade un destino. Usa {provider} como proveedor de alojamiento y {host} como dominio.",
      "Nella scheda {launch}, aggiungi una destinazione. Scegli {provider} per l’hosting e inserisci {host} come dominio.",
    ],
  "a team": ["une équipe", "ein Team", "un equipo", "un team"],
  "Choose {launch}. If Bob asks for an API key, open the request in your browser and choose {personal} or {team} under {issue}. Approve the request, then return to Bob.":
    [
      "Cliquez sur {launch}. Si Oncle Bob demande une clé d’API, ouvrez la demande dans votre navigateur. Sous « {issue} », sélectionnez {personal} ou {team}. Approuvez la demande, puis revenez dans Oncle Bob.",
      "Wähle „{launch}“. Falls Bob einen API-Schlüssel anfordert, öffne die Anfrage im Browser. Wähle unter „{issue}“ entweder „{personal}“ oder {team}. Genehmige die Anfrage und kehre zu Bob zurück.",
      "Elige {launch}. Si Bob te pide una clave de API, abre la solicitud en el navegador y elige {personal} o {team} en {issue}. Aprueba la solicitud y vuelve a Bob.",
      "Seleziona {launch}. Se Bob richiede una chiave API, apri la richiesta nel browser e seleziona {personal} o {team} nel campo {issue}. Approva la richiesta e torna a Bob.",
    ],
  "Install {cli}": [
    "Installer {cli}",
    "{cli} installieren",
    "Instala {cli}",
    "Installa {cli}",
  ],
  "Set an API key": [
    "Configurer une clé d’API",
    "API-Schlüssel einrichten",
    "Configura una clave de API",
    "Configura una chiave API",
  ],
  "skip to the upload command": [
    "passer à la commande d’envoi",
    "direkt zum Upload-Befehl springen",
    "ve directamente al comando de subida",
    "passa al comando di caricamento",
  ],
  "Already installed? {key} or {skip}.": [
    "xmit est déjà installé ? {key} ou {skip}.",
    "Schon installiert? {key} oder {skip}.",
    "¿Ya has instalado xmit? {key} o {skip}.",
    "Hai già installato xmit? {key} o {skip}.",
  ],
  "npm (in your project)": [
    "npm (dans votre projet)",
    "npm (im Projekt)",
    "npm (en tu proyecto)",
    "npm (nel progetto)",
  ],
  "npm (global)": [
    "npm (installation globale)",
    "npm (globale Installation)",
    "npm (instalación global)",
    "npm (installazione globale)",
  ],
  "archive": ["fichier compressé", "Archiv", "archivo comprimido", "archivio"],
  "Install {brew} if you haven’t already.": [
    "Installez {brew} si ce n’est pas déjà fait.",
    "Installiere {brew}, falls du es noch nicht hast.",
    "Instala {brew} si aún no lo has hecho.",
    "Installa {brew} se non l’hai già fatto.",
  ],
  "Run {command}.": [
    "Exécutez {command}.",
    "Führe {command} aus.",
    "Ejecuta {command}.",
    "Esegui {command}.",
  ],
  "Install with {command}.": [
    "Installez xmit avec {command}.",
    "Installiere xmit mit {command}.",
    "Instala xmit con {command}.",
    "Installa xmit con {command}.",
  ],
  "Make sure your {path} includes {bin}.": [
    "Vérifiez que le répertoire {bin} figure dans la variable {path}.",
    "Prüfe, ob die Umgebungsvariable {path} den Ordner {bin} enthält.",
    "Asegúrate de que {path} incluya {bin}.",
    "Assicurati che {path} includa {bin}.",
  ],
  "latest release": [
    "dernière version",
    "neueste Version",
    "última versión",
    "ultima versione",
  ],
  "Download xmit from the {release}.": [
    "Téléchargez la {release} de xmit.",
    "Lade die {release} von xmit herunter.",
    "Descarga xmit desde la página de la {release}.",
    "Scarica xmit dalla pagina dell’{release}.",
  ],
  "Place the {binary} binary in your {path}.": [
    "Placez l’exécutable {binary} dans un répertoire figurant dans la variable {path}.",
    "Lege die ausführbare Datei {binary} in einem Verzeichnis ab, das in {path} aufgeführt ist.",
    "Coloca el ejecutable {binary} en un directorio de tu {path}.",
    "Inserisci l’eseguibile {binary} in una directory del tuo {path}.",
  ],
  "Add a dependency with {command}.": [
    "Ajoutez une dépendance avec {command}.",
    "Füge mit {command} die xmit-CLI als Entwicklungsabhängigkeit hinzu.",
    "Añade una dependencia con {command}.",
    "Aggiungi una dipendenza con {command}.",
  ],
  "Create a {deploy} script in {file}. This example runs a build script first.":
    [
      "Créez un script {deploy} dans {file}. Cet exemple exécute d’abord un script de compilation.",
      "Erstelle in {file} ein Skript namens {deploy}. In diesem Beispiel wird zuerst ein Build-Skript ausgeführt.",
      "Crea un script {deploy} en {file}. En este ejemplo se ejecuta primero un script de compilación.",
      "Crea uno script {deploy} in {file}. In questo esempio viene eseguito prima uno script di build.",
    ],
  "Loading…": ["Chargement…", "Wird geladen…", "Cargando…", "Caricamento…"],
  "Choose a domain": [
    "Choisir un domaine",
    "Domain auswählen",
    "Elige un dominio",
    "Scegli un dominio",
  ],
  "Choose a team": [
    "Choisir une équipe",
    "Team auswählen",
    "Elige un equipo",
    "Scegli un team",
  ],
  "Manage teams": [
    "Gérer les équipes",
    "Teams verwalten",
    "Gestionar equipos",
    "Gestisci i team",
  ],
  "You don’t have any teams yet.": [
    "Vous n’avez pas encore d’équipe.",
    "Du hast noch keine Teams.",
    "Aún no tienes ningún equipo.",
    "Non hai ancora nessun team.",
  ],
  "Configure DNS": [
    "Configurer le DNS",
    "DNS konfigurieren",
    "Configura el DNS",
    "Configura il DNS",
  ],
  "Sign in to get the DNS records for your team.": [
    "Connectez-vous pour obtenir les enregistrements DNS de votre équipe.",
    "Melde dich an, um die DNS-Einträge für dein Team abzurufen.",
    "Inicia sesión para obtener los registros DNS de tu equipo.",
    "Accedi per ottenere i record DNS del tuo team.",
  ],
  "Enter a domain above to see DNS configuration instructions.": [
    "Saisissez un domaine ci-dessus pour afficher les instructions de configuration DNS.",
    "Gib oben eine Domain ein, um die Anleitung zur DNS-Konfiguration zu sehen.",
    "Introduce un dominio arriba para ver las instrucciones de configuración del DNS.",
    "Inserisci un dominio qui sopra per vedere le istruzioni di configurazione del DNS.",
  ],
  "For the zone apex, create an {alias} or {aname} record.": [
    "À la racine de la zone, créez un enregistrement {alias} ou {aname}.",
    "Erstelle für die Stammdomain der DNS-Zone einen {alias}- oder {aname}-Eintrag.",
    "En la raíz de la zona, crea un registro {alias} o {aname}.",
    "Per la radice della zona, crea un record {alias} o {aname}.",
  ],
  "On Cloudflare, use a DNS-only {cname} at {root} in place of {alias}. Cloudflare flattens it automatically.": [
    "Sur Cloudflare, utilisez un {cname} en mode DNS uniquement à la racine ({root}) à la place de l’{alias}. Cloudflare l’aplatit automatiquement.",
    "Verwende bei Cloudflare für {root} statt eines {alias}-Eintrags einen {cname}-Eintrag im Modus „Nur DNS“. Cloudflare übernimmt das CNAME-Flattening automatisch.",
    "En Cloudflare, sustituye el registro {alias} de la raíz ({root}) por un {cname} en modo «Solo DNS». Cloudflare aplica el aplanamiento automáticamente.",
    "Su Cloudflare, per la radice ({root}) usa un record {cname} in modalità «Solo DNS» al posto di un record {alias}. Cloudflare applica il flattening automaticamente.",
  ],
  "For its {www} subdomain, create a {cname} record.": [
    "Pour son sous-domaine {www}, créez un enregistrement {cname}.",
    "Erstelle für die Subdomain {www} einen {cname}-Eintrag.",
    "Para el subdominio {www}, crea un registro {cname}.",
    "Per il sottodominio {www}, crea un record {cname}.",
  ],
  "Create a {txt} record to establish ownership.": [
    "Créez un enregistrement {txt} pour prouver que le domaine vous appartient.",
    "Erstelle einen {txt}-Eintrag, um zu bestätigen, dass dir die Domain gehört.",
    "Crea un registro {txt} para demostrar que el dominio te pertenece.",
    "Crea un record {txt} per dimostrare la proprietà del dominio.",
  ],
  "Choose DNS only (no proxy) and disable CNAME flattening so xmit can verify your subdomain.": [
    "Sélectionnez « DNS uniquement » (sans proxy) et désactivez l’aplatissement des enregistrements CNAME pour que xmit puisse vérifier votre sous-domaine.",
    "Wähle „Nur DNS“ (ohne Proxy) und deaktiviere CNAME-Flattening, damit xmit deine Subdomain überprüfen kann.",
    "Elige «Solo DNS» (sin proxy) y desactiva el aplanamiento de CNAME para que xmit pueda verificar tu subdominio.",
    "Scegli «Solo DNS» (senza proxy) e disattiva il flattening CNAME per consentire a xmit di verificare il sottodominio.",
  ],
  "For the subdomain, create a {cname} record.": [
    "Pour le sous-domaine, créez un enregistrement {cname}.",
    "Erstelle für die Subdomain einen {cname}-Eintrag.",
    "Para el subdominio, crea un registro {cname}.",
    "Per il sottodominio, crea un record {cname}.",
  ],
  "personal API key": [
    "clé d’API personnelle",
    "persönlichen API-Schlüssel",
    "clave de API personal",
    "chiave API personale",
  ],
  "On your own computer, create a {key} and run {command}. Enter the key when prompted to keep it out of your shell history and terminal output. A personal key works across your teams.":
    [
      "Sur votre ordinateur, créez une {key} et exécutez {command}. Saisissez la clé à l’invite pour qu’elle n’apparaisse ni dans l’historique du shell ni dans la sortie du terminal. Une clé personnelle fonctionne pour toutes vos équipes.",
      "Erstelle auf deinem Computer einen {key} und führe {command} aus. Gib den Schlüssel erst nach Aufforderung ein, damit er weder im Shell-Verlauf noch in der Terminalausgabe erscheint. Ein persönlicher Schlüssel gilt für alle deine Teams.",
      "En tu ordenador, crea una {key} y ejecuta {command}. Introduce la clave cuando se te solicite para que no aparezca en el historial del intérprete de comandos ni en la salida del terminal. Una clave personal funciona en todos tus equipos.",
      "Sul tuo computer, crea una {key} ed esegui {command}. Inserisci la chiave quando richiesto per evitare che compaia nella cronologia della shell o nell’output del terminale. Una chiave personale funziona per tutti i tuoi team.",
    ],
  "For CI and shared deployments, open {keys}.": [
    "Pour l’intégration continue et les déploiements en équipe, cliquez sur {keys}.",
    "Öffne für CI und gemeinsame Deployments die Seite „{keys}“.",
    "Para la integración continua y los despliegues compartidos, abre {keys}.",
    "Per l’integrazione continua e per pubblicare in team, apri {keys}.",
  ],
  "For CI and shared deployments, go to {admin} and choose {keys} under your team.":
    [
      "Pour l’intégration continue et les déploiements en équipe, ouvrez {admin}, puis sélectionnez {keys} sous le nom de votre équipe.",
      "Öffne für CI und gemeinsame Deployments den Bereich „{admin}“ und wähle bei deinem Team „{keys}“.",
      "Para la integración continua y los despliegues compartidos, ve a {admin} y elige {keys} en tu equipo.",
      "Per l’integrazione continua e per pubblicare in team, vai su {admin} e scegli {keys} nella sezione del tuo team.",
    ],
  "Create a key and store it as the {variable} environment variable.": [
    "Créez une clé et enregistrez-la dans la variable d’environnement {variable}.",
    "Erstelle einen Schlüssel und speichere ihn in der Umgebungsvariablen {variable}.",
    "Crea una clave y guárdala en la variable de entorno {variable}.",
    "Crea una chiave e salvala nella variabile d’ambiente {variable}.",
  ],
  "Upload your site": [
    "Envoyer votre site",
    "Website hochladen",
    "Sube tu sitio",
    "Carica il sito",
  ],
  "provisioned an API key": [
    "créé une clé d’API",
    "einen API-Schlüssel eingerichtet",
    "creado una clave de API",
    "creato una chiave API",
  ],
  "configured DNS": [
    "configuré le DNS",
    "DNS konfiguriert",
    "configurado el DNS",
    "configurato il DNS",
  ],
  "You’ve already {key} and {dns}.": [
    "Vous avez déjà {key} et {dns}.",
    "Du hast bereits {key} und {dns}.",
    "Ya has {key} y {dns}.",
    "Hai già {key} e {dns}.",
  ],
  "You’ve already {key}.": [
    "Vous avez déjà {key}.",
    "Du hast bereits {key}.",
    "Ya has {key}.",
    "Hai già {key}.",
  ],
  "Upload your project with {command} in the root of your site hierarchy (or, if it’s called {dist}, its parent directory). To specify a directory, pass a second argument, like {example}.":
    [
      "Envoyez votre projet en exécutant {command} à la racine de votre site ou, si celle-ci s’appelle {dist}, dans le dossier parent. Pour préciser le dossier, passez un second argument, par exemple {example}.",
      "Führe zum Hochladen deines Projekts den Befehl {command} im Stammverzeichnis deiner Website aus. Heißt dieses Verzeichnis {dist}, kannst du den Befehl auch im übergeordneten Verzeichnis ausführen. Alternativ kannst du den Ordner als zweites Argument angeben, zum Beispiel {example}.",
      "Para subir el proyecto, ejecuta {command} desde el directorio raíz de tu sitio o, si este se llama {dist}, desde el directorio superior. Para indicar qué directorio quieres subir, añade su ruta como segundo argumento, por ejemplo, {example}.",
      "Per caricare il progetto, esegui {command} nella cartella principale del sito. Se la cartella si chiama {dist}, esegui il comando nella cartella che la contiene. Per specificare una cartella, passane il percorso come secondo argomento, ad esempio {example}.",
    ],
  "By default, uploads are launched automatically. If you’ve turned that off, visit your site’s admin page to launch the upload.":
    [
      "Par défaut, chaque envoi est automatiquement mis en ligne. Si vous avez désactivé cette option, publiez la version envoyée depuis la page d’administration du site.",
      "Standardmäßig werden Uploads automatisch veröffentlicht. Wenn du das deaktiviert hast, veröffentliche den Upload auf der Verwaltungsseite deiner Website.",
      "De forma predeterminada, cada versión se publica automáticamente al subirla. Si has desactivado esta opción, puedes publicar la versión desde la página de administración del sitio.",
      "Per impostazione predefinita, ogni versione caricata viene pubblicata automaticamente. Se hai disattivato questa opzione, pubblicala dalla pagina di amministrazione del sito.",
    ],
  "Optional configuration": [
    "Configuration facultative",
    "Optionale Konfiguration",
    "Configuración opcional",
    "Configurazione facoltativa",
  ],
  "Choose your preferred configuration format.": [
    "Choisissez le format de configuration que vous préférez.",
    "Wähle dein bevorzugtes Konfigurationsformat.",
    "Elige el formato de configuración que prefieras.",
    "Scegli il formato di configurazione che preferisci.",
  ],
  "To configure your site, create a file called {file} in the uploaded directory (in {public} for Vite).":
    [
      "Pour configurer votre site, créez un fichier nommé {file} dans le dossier à envoyer (dans {public} pour Vite).",
      "Lege zur Konfiguration deiner Website im Ordner, den du hochlädst, eine Datei namens {file} an. Bei Vite gehört sie in den Ordner {public}.",
      "Para configurar el sitio, crea un archivo llamado {file} en el directorio que vas a subir (en {public} si usas Vite).",
      "Per configurare il sito, crea un file chiamato {file} nella directory da caricare (in {public} per Vite).",
    ],
  "The {format} format supports comments, trailing commas, single-quoted strings, and unquoted keys.":
    [
      "Le format {format} accepte les commentaires, les virgules finales, les chaînes entre guillemets simples et les clés sans guillemets.",
      "Das Format {format} unterstützt Kommentare, abschließende Kommas, Zeichenketten in einfachen Anführungszeichen und Schlüssel ohne Anführungszeichen.",
      "El formato {format} admite comentarios, comas finales, cadenas entre comillas simples y claves sin comillas.",
      "Il formato {format} supporta commenti, virgole finali, stringhe tra apici singoli e chiavi senza virgolette.",
    ],
  "Learn more about TOML syntax": [
    "En savoir plus sur la syntaxe TOML",
    "Mehr über die TOML-Syntax erfahren",
    "Más información sobre la sintaxis de TOML",
    "Scopri di più sulla sintassi TOML",
  ],
  "Custom 404": [
    "Page 404 personnalisée",
    "Eigene 404-Seite",
    "Página 404 personalizada",
    "Pagina 404 personalizzata",
  ],
  "Custom headers": [
    "En-têtes personnalisés",
    "Eigene Header",
    "Cabeceras personalizadas",
    "Intestazioni personalizzate",
  ],
  "Redirects": [
    "Redirections",
    "Weiterleitungen",
    "Redirecciones",
    "Reindirizzamenti",
  ],
  "Use this setting for single-page applications (SPAs) where every path without a matching file should serve the same page. A regular one-page website doesn’t need it.":
    [
      "Pour une application monopage (SPA), utilisez ce réglage si tous les chemins sans fichier correspondant doivent renvoyer la même page. Un site classique d’une seule page n’en a pas besoin.",
      "Nutze diese Einstellung für eine Single-Page-App (SPA), wenn xmit für alle Pfade ohne passende Datei dieselbe Seite ausliefern soll. Für eine einfache Website mit nur einer Seite brauchst du keinen solchen Fallback.",
      "Usa esta opción si tu aplicación de una sola página (SPA) debe mostrar la misma página en todas las rutas que no correspondan a un archivo. Un sitio web convencional de una sola página no necesita esta opción.",
      "Usa questa impostazione se la tua applicazione a pagina singola (SPA) deve mostrare la stessa pagina per tutti i percorsi che non corrispondono a un file. Un normale sito di una sola pagina non ne ha bisogno.",
    ],
  "Example configuration": [
    "Exemple de configuration",
    "Beispielkonfiguration",
    "Ejemplo de configuración",
    "Esempio di configurazione",
  ],
  "cache assets for a year": [
    "mettre les ressources en cache pendant un an",
    "Ressourcen ein Jahr lang zwischenspeichern",
    "guardar los recursos en caché durante un año",
    "conserva le risorse nella cache per un anno",
  ],
  "add CORS": [
    "activer CORS",
    "CORS aktivieren",
    "activar CORS",
    "attiva CORS",
  ],
  "unset referrer-policy": [
    "supprimer l’en-tête referrer-policy",
    "referrer-policy entfernen",
    "eliminar referrer-policy",
    "rimuovi referrer-policy",
  ],
  "Redirects match only the path and pass the query string through. For example, {from} redirects to {to}. If the destination already has query parameters, xmit appends the incoming ones.":
    [
      "Les redirections s’appliquent uniquement au chemin et conservent les paramètres de l’URL. Par exemple, {from} redirige vers {to}. Si la destination contient déjà des paramètres, xmit y ajoute ceux de l’URL d’origine.",
      "Bei Weiterleitungen prüft xmit nur den Pfad und übernimmt die URL-Parameter. So wird etwa {from} auf {to} weitergeleitet. Enthält das Ziel bereits URL-Parameter, hängt xmit die Parameter der ursprünglichen Anfrage an.",
      "Las redirecciones solo tienen en cuenta la ruta y conservan la cadena de consulta. Por ejemplo, {from} redirige a {to}. Si el destino ya tiene parámetros de consulta, xmit añade los de la solicitud original.",
      "Le regole di reindirizzamento si applicano solo al percorso e conservano i parametri della query. Ad esempio, {from} reindirizza a {to}. Se la destinazione ha già parametri di query, xmit aggiunge quelli della richiesta originale.",
    ],
  "Receive form submissions by email without backend code.": [
    "Recevez les réponses aux formulaires par e-mail sans écrire de code côté serveur.",
    "Erhalte Formulareingaben per E-Mail, ohne Backend-Code zu schreiben.",
    "Recibe los datos de los formularios por correo electrónico sin escribir código de servidor.",
    "Ricevi i dati dei moduli via email senza scrivere codice lato server.",
  ],
  "Learn how to configure and use Form2Mail": [
    "Découvrez comment configurer et utiliser Form2Mail",
    "Erfahre, wie du Form2Mail einrichtest und verwendest",
    "Aprende a configurar y usar Form2Mail",
    "Scopri come configurare e usare Form2Mail",
  ],
  "Your site is an {indieAuth} identity by default. Members of its team can sign in to IndieAuth clients with the site’s URL and approve sign-ins with their xmit passkey. This section supplies data for the {profile} and {email} scopes. All fields are optional.":
    [
      "Par défaut, votre site fait office d’identité {indieAuth}. Les membres de son équipe peuvent se connecter aux clients IndieAuth avec l’URL du site et confirmer la connexion avec leur clé d’accès xmit. Cette section fournit les données correspondant aux autorisations {profile} et {email}. Tous les champs sont facultatifs.",
      "Deine Website dient standardmäßig als {indieAuth}-Identität. Teammitglieder können sich mit der URL der Website bei IndieAuth-Clients anmelden und die Anmeldung mit ihrem xmit-Passkey bestätigen. Dieser Abschnitt liefert die Daten für die Berechtigungen {profile} und {email}. Alle Felder sind optional.",
      "De forma predeterminada, tu sitio funciona como identidad de {indieAuth}. Los miembros del equipo pueden iniciar sesión en clientes de IndieAuth con la URL del sitio y autorizar el inicio de sesión con su llave de acceso de xmit. Esta sección proporciona los datos correspondientes a los permisos {profile} y {email}. Todos los campos son opcionales.",
      "Per impostazione predefinita, il tuo sito funge da identità {indieAuth}. I membri del team possono accedere ai client IndieAuth con l’URL del sito e confermare l’accesso con la passkey di xmit. Questa sezione fornisce i dati per le autorizzazioni {profile} ed {email}. Tutti i campi sono facoltativi.",
    ],
  "To disable IndieAuth for the site, including discovery headers and sign-ins, use this setting.":
    [
      "Pour désactiver IndieAuth sur le site, y compris les en-têtes de découverte et les connexions, utilisez ce réglage.",
      "Mit dieser Einstellung deaktivierst du IndieAuth für die Website, einschließlich der Discovery-Header und Anmeldungen.",
      "Usa esta opción para desactivar IndieAuth en el sitio, incluidas las cabeceras de descubrimiento y los inicios de sesión.",
      "Usa questa impostazione per disattivare IndieAuth sul sito, incluse le intestazioni di rilevamento e gli accessi.",
    ],
  "IndieAuth announcement": [
    "billet d’annonce d’IndieAuth",
    "Ankündigung zu IndieAuth",
    "anuncio de IndieAuth",
    "annuncio di IndieAuth",
  ],
  "You can then advertise another IndieAuth provider with a custom {header} header or a {element} element in your HTML. Learn more in the {announcement}.":
    [
      "Vous pouvez ensuite indiquer un autre fournisseur IndieAuth avec un en-tête {header} personnalisé ou un élément {element} dans votre HTML. Pour en savoir plus, consultez le {announcement}.",
      "Danach kannst du über einen eigenen {header}-Header oder ein {element}-Element in deinem HTML einen anderen IndieAuth-Anbieter angeben. Mehr dazu erfährst du in der {announcement}.",
      "Después puedes indicar otro proveedor de IndieAuth con una cabecera {header} personalizada o un elemento {element} en el HTML. Más información en el {announcement}.",
      "Puoi quindi indicare un altro provider IndieAuth con un’intestazione {header} personalizzata o un elemento {element} nel codice HTML. Per saperne di più, leggi l’{announcement}.",
    ],
  "our blog": ["notre blog", "unserem Blog", "nuestro blog", "nostro blog"],
  "We also publish guides on {blog}.": [
    "Nous publions aussi des guides sur {blog}.",
    "Wir veröffentlichen auch Anleitungen auf {blog}.",
    "También publicamos guías en {blog}.",
    "Pubblichiamo anche guide sul {blog}.",
  ],
});
