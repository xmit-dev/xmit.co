import { defineMessages } from "../i18n";

// Match the API's error strings exactly until it provides stable error codes.
export const { t, has } = defineMessages({
  "The file service could not complete the request. Try again.": [
    "Le service de fichiers n’a pas pu traiter la demande. Réessayez.",
    "Der Dateidienst konnte die Anfrage nicht abschließen. Versuche es erneut.",
    "El servicio de archivos no pudo completar la solicitud. Inténtalo de nuevo.",
    "Il servizio di gestione dei file non è riuscito a completare la richiesta. Riprova."
  ],
  "Sign in to manage files.": ["Connectez-vous pour gérer les fichiers.", "Melde dich an, um Dateien zu verwalten.", "Inicia sesión para gestionar los archivos.", "Accedi per gestire i file."],
  "This site, upload, or file is unavailable.": [
    "Ce site, cet envoi ou ce fichier est indisponible.",
    "Diese Website, dieser Upload oder diese Datei ist nicht verfügbar.",
    "No se puede acceder al sitio, a la versión subida o al archivo.",
    "Questo sito, caricamento o file non è disponibile."
  ],
  "The base upload is no longer available. Select another upload.": [
    "La version de départ n’est plus disponible. Sélectionnez-en une autre.",
    "Der ursprüngliche Upload ist nicht mehr verfügbar. Wähle einen anderen Upload aus.",
    "La versión de origen ya no está disponible. Selecciona otra.",
    "Il caricamento di partenza non è più disponibile. Selezionane un altro."
  ],
  "This file or bundle exceeds the browser limit.": [
    "Ce fichier ou ce paquet dépasse la limite du navigateur.",
    "Diese Datei oder dieses Paket überschreitet das Browserlimit.",
    "Este archivo o paquete supera el límite del navegador.",
    "Questo file o pacchetto supera il limite del browser."
  ],
  "Invalid file hash": ["Empreinte de fichier invalide", "Ungültiger Datei-Hash", "Hash de archivo no válido", "Hash del file non valido"],
  "Expected a file or hash field": ["Indiquez un fichier ou son empreinte", "Ein Datei- oder Hash-Feld wird erwartet", "Se esperaba un campo de archivo o de hash", "È richiesto un campo per il file o l’hash"],
  "A file needs a path": ["Un chemin est requis pour chaque fichier", "Eine Datei benötigt einen Pfad", "Cada archivo necesita una ruta", "Ogni file richiede un percorso"],
  "Invalid UTF-8 file path": ["Chemin de fichier UTF-8 invalide", "Ungültiger UTF-8-Dateipfad", "Ruta de archivo UTF-8 no válida", "Il percorso del file non è codificato correttamente in UTF-8"],
  "Use distinct file paths": ["Utilisez des chemins de fichiers distincts", "Verwende unterschiedliche Dateipfade", "Usa rutas de archivo distintas", "Usa percorsi di file distinti"],
  "The site file list is too large": ["La liste des fichiers du site est trop volumineuse", "Die Dateiliste der Website ist zu groß", "La lista de archivos del sitio es demasiado grande", "L’elenco dei file del sito è troppo grande"],
  "Use distinct file paths, at most 15 levels deep and 100 files per upload": [
    "Utilisez des chemins distincts, avec au maximum 15 niveaux et 100 fichiers par envoi",
    "Verwende eindeutige Dateipfade mit höchstens 15 Ebenen und lade maximal 100 Dateien auf einmal hoch",
    "Usa rutas distintas con un máximo de 15 niveles y 100 archivos por subida",
    "Usa percorsi distinti con una profondità massima di 15 livelli. Puoi caricare al massimo 100 file per volta"
  ],
  "Select at least one file": ["Sélectionnez au moins un fichier", "Wähle mindestens eine Datei aus", "Selecciona al menos un archivo", "Seleziona almeno un file"],
  "Invalid multipart upload": ["Envoi en plusieurs parties invalide", "Ungültiger mehrteiliger Upload", "Subida en varias partes no válida", "Caricamento multipart non valido"],
  "Invalid xmit bundle root": ["Racine du paquet xmit invalide", "Ungültiges Stammverzeichnis des xmit-Pakets", "Raíz del paquete de xmit no válida", "Radice del pacchetto xmit non valida"],
  "A directory already has that name": ["Un dossier porte déjà ce nom", "Ein Ordner mit diesem Namen ist bereits vorhanden", "Ya hay una carpeta con ese nombre", "Esiste già una cartella con questo nome"],
  "A file blocks this directory": ["Un fichier empêche la création de ce dossier", "Eine Datei blockiert diesen Ordner", "Un archivo bloquea esta carpeta", "Un file impedisce la creazione di questa cartella"],
  "Invalid site-relative path": ["Chemin relatif au site invalide", "Ungültiger relativer Website-Pfad", "Ruta relativa al sitio no válida", "Percorso relativo al sito non valido"],
  "Check at most 100 file hashes at a time": ["Vérifiez au maximum 100 empreintes de fichiers à la fois", "Prüfe höchstens 100 Datei-Hashes auf einmal", "Comprueba como máximo 100 hashes de archivo a la vez", "Verifica al massimo 100 hash di file alla volta"],
  "File uploads are busy": ["Le service d’envoi de fichiers est occupé", "Der Upload-Dienst ist ausgelastet", "El servicio de subida de archivos está ocupado", "Il servizio di caricamento dei file è occupato"],
  "Expected file contents": ["Le contenu du fichier est requis", "Dateiinhalt erwartet", "Se esperaba el contenido del archivo", "È richiesto il contenuto del file"],
  "File upload timed out": ["Délai d’envoi du fichier dépassé", "Zeitüberschreitung beim Datei-Upload", "Se agotó el tiempo de espera al subir el archivo", "Tempo scaduto durante il caricamento del file"],
  "Publishing writes are disabled": [
    "Les opérations de publication sont désactivées",
    "Das Speichern neuer Versionen ist deaktiviert",
    "La publicación de cambios está desactivada",
    "Le operazioni di scrittura per la pubblicazione sono disattivate"
  ],
  "The request must come from this site": ["La demande doit provenir de ce site", "Die Anfrage muss von dieser Website stammen", "La solicitud debe proceder de este sitio", "La richiesta deve provenire da questo sito"],
  "Invalid edit operation": ["Opération de modification invalide", "Ungültiger Bearbeitungsvorgang", "Operación de edición no válida", "Operazione di modifica non valida"],
  "A site replacement must start from an empty upload": [
    "Le remplacement d’un site doit partir d’un envoi vide",
    "Zum Ersetzen einer Website musst du mit einem leeren Upload beginnen",
    "Para sustituir un sitio, debes partir de una versión vacía",
    "Per sostituire un sito devi partire da un caricamento vuoto"
  ],
  "This edit already has different files": ["D’autres fichiers sont déjà associés à cette modification", "Diese Änderung enthält bereits andere Dateien", "Esta edición ya contiene otros archivos", "Questa modifica contiene già altri file"],
  "Upload the missing file contents": ["Envoyez le contenu des fichiers manquants", "Lade die fehlenden Dateiinhalte hoch", "Sube el contenido de los archivos que faltan", "Carica il contenuto dei file mancanti"],
  "A file or folder already has that name": [
    "Un fichier ou un dossier porte déjà ce nom",
    "Eine Datei oder ein Ordner mit diesem Namen ist bereits vorhanden",
    "Ya hay un archivo o una carpeta con ese nombre",
    "Esiste già un file o una cartella con questo nome"
  ],
  "The site changed during the edit. Try again.": [
    "Le site a changé pendant la modification. Réessayez.",
    "Die Website wurde während der Bearbeitung geändert. Versuche es erneut.",
    "El sitio cambió durante la edición. Inténtalo de nuevo.",
    "Il sito è cambiato durante la modifica. Riprova."
  ],
  "Launching is disabled for this origin": ["La publication est désactivée pour cette origine", "Von dieser Webadresse aus kannst du keine Versionen veröffentlichen", "La publicación está desactivada para este origen", "La pubblicazione è disattivata per questa origine"],
  "Site changed during launch. Try again.": [
    "Le site a changé pendant la publication. Réessayez.",
    "Die Website wurde während der Veröffentlichung geändert. Versuche es erneut.",
    "El sitio cambió durante la publicación. Inténtalo de nuevo.",
    "Il sito è cambiato durante la pubblicazione. Riprova."
  ],
  "The live upload cannot be deleted": ["Impossible de supprimer la version actuellement en ligne", "Der veröffentlichte Upload kann nicht gelöscht werden", "No se puede eliminar la versión que está en línea", "Non puoi eliminare la versione attualmente online"],
  "The site changed during deletion. Try again.": [
    "Le site a changé pendant la suppression. Réessayez.",
    "Die Website wurde während des Löschens geändert. Versuche es erneut.",
    "El sitio cambió durante la eliminación. Inténtalo de nuevo.",
    "Il sito è cambiato durante l’eliminazione. Riprova."
  ],
  "Move or remove the team's sites first": ["Commencez par déplacer ou supprimer les sites de l’équipe", "Verschiebe oder lösche zuerst die Websites des Teams", "Primero mueve o elimina los sitios del equipo", "Prima sposta o elimina i siti del team"],
  "Expected a file field": ["Un fichier est requis", "Ein Dateifeld wird erwartet", "Se esperaba un campo de archivo", "È richiesto un campo per il file"],
  "Invalid domain": ["Domaine invalide", "Ungültige Domain", "Dominio no válido", "Dominio non valido"],
  "Enter a valid HTTPS URL for a site on xmit": [
    "Saisissez une URL HTTPS valide pour un site sur xmit",
    "Gib eine gültige HTTPS-URL für eine Website auf xmit ein",
    "Introduce una URL HTTPS válida de un sitio en xmit",
    "Inserisci un URL HTTPS valido per un sito su xmit"
  ],
  "Feature up to 24 domains": ["Choisissez au plus 24 domaines", "Wähle höchstens 24 Domains aus", "Destaca hasta 24 dominios", "Metti in evidenza fino a 24 domini"],
  "Feature each domain only once": ["Ne sélectionnez chaque domaine qu’une fois", "Wähle jede Domain nur einmal aus", "Destaca cada dominio una sola vez", "Metti in evidenza ogni dominio una sola volta"],
  "Enter a description of up to 160 characters": [
    "Saisissez une description de 160 caractères maximum",
    "Gib eine Beschreibung mit höchstens 160 Zeichen ein",
    "Introduce una descripción de hasta 160 caracteres",
    "Inserisci una descrizione di massimo 160 caratteri"
  ],
  "Choose a domain mapped to a site on xmit": [
    "Choisissez un domaine associé à un site sur xmit",
    "Wähle eine Domain aus, die mit einer Website auf xmit verknüpft ist",
    "Elige un dominio vinculado a un sitio en xmit",
    "Scegli un dominio collegato a un sito su xmit"
  ],
  "Invalid settings value": ["Valeur de paramètre invalide", "Ungültiger Einstellungswert", "Valor de configuración no válido", "Valore dell’impostazione non valido"],
  "Invalid passkey ID": ["Identifiant de clé d’accès invalide", "Ungültige Passkey-ID", "Identificador de llave de acceso no válido", "ID della passkey non valido"],
  "Keep at least one passkey on your account": ["Conservez au moins une clé d’accès sur votre compte", "Behalte mindestens einen Passkey für dein Konto", "Conserva al menos una llave de acceso en tu cuenta", "Mantieni almeno una passkey sul tuo account"],
  "Enter a valid publishing domain": ["Saisissez un domaine de publication valide", "Gib eine gültige Domain für die Veröffentlichung ein", "Introduce un dominio de publicación válido", "Inserisci un dominio di pubblicazione valido"],
  "This domain is already in use": ["Ce domaine est déjà utilisé", "Diese Domain wird bereits verwendet", "Este dominio ya está en uso", "Questo dominio è già in uso"],
  "Custom domain verification is unavailable": [
    "La vérification des domaines personnalisés est indisponible",
    "Die Überprüfung eigener Domains ist nicht verfügbar",
    "La verificación de dominios personalizados no está disponible",
    "La verifica dei domini personalizzati non è disponibile"
  ],
  "Add the DNS ownership record for this team before creating the site": [
    "Ajoutez l’enregistrement DNS attestant que le domaine appartient à cette équipe avant de créer le site",
    "Füge vor dem Erstellen der Website den DNS-Eintrag hinzu, der die Inhaberschaft dieses Teams bestätigt",
    "Antes de crear el sitio, añade el registro DNS que acredita la propiedad del dominio para este equipo",
    "Prima di creare il sito, aggiungi il record DNS che attesta la proprietà del dominio per questo team"
  ],
  "Invalid API key request": ["Demande de clé d’API invalide", "Ungültige Anfrage für einen API-Schlüssel", "Solicitud de clave de API no válida", "Richiesta di chiave API non valida"],
  "Enter an API key name up to 128 bytes": [
    "Saisissez un nom de clé d’API de 128 octets maximum",
    "Gib einen Namen mit höchstens 128 Byte für den API-Schlüssel ein",
    "Introduce un nombre de clave de API de hasta 128 bytes",
    "Il nome della chiave API non può superare i 128 byte"
  ],
  "The account changed during key creation": ["Le compte a changé pendant la création de la clé", "Das Konto wurde beim Erstellen des Schlüssels geändert", "La cuenta cambió durante la creación de la clave", "L’account è cambiato durante la creazione della chiave"],
  "Invalid API key ID": ["Identifiant de clé d’API invalide", "Ungültige API-Schlüssel-ID", "Identificador de clave de API no válido", "ID della chiave API non valido"],
  "The account changed during key revocation": ["Le compte a changé pendant la révocation de la clé", "Das Konto wurde beim Widerrufen des Schlüssels geändert", "La cuenta cambió durante la revocación de la clave", "L’account è cambiato durante la revoca della chiave"],
  "Settings changes are disabled for this origin": [
    "La modification des paramètres est désactivée pour cette origine",
    "Von dieser Webadresse aus kannst du keine Einstellungen ändern",
    "Los cambios de configuración están desactivados para este origen",
    "Le modifiche alle impostazioni sono disattivate per questa origine"
  ],
  "Enter a name up to 512 bytes": ["Saisissez un nom de 512 octets maximum", "Gib einen Namen mit höchstens 512 Byte ein", "Introduce un nombre de hasta 512 bytes", "Il nome non può superare i 512 byte"],
  "Enter a password up to 1024 bytes": ["Saisissez un mot de passe de 1 024 octets maximum", "Gib ein Passwort mit höchstens 1.024 Byte ein", "Introduce una contraseña de hasta 1024 bytes", "La password non può superare i 1.024 byte"],
  "No settings changes supplied": ["Aucune modification des paramètres n’a été indiquée", "Keine Einstellungsänderungen angegeben", "No se han indicado cambios de configuración", "Non è stata specificata alcuna modifica alle impostazioni"],
  "Enter a team name up to 512 bytes": ["Saisissez un nom d’équipe de 512 octets maximum", "Gib einen Teamnamen mit höchstens 512 Byte ein", "Introduce un nombre de equipo de hasta 512 bytes", "Il nome del team non può superare i 512 byte"],
  "Invalid destination team": ["Équipe destinataire invalide", "Ungültiges Zielteam", "Equipo de destino no válido", "Team di destinazione non valido"],
  "The site is missing from its current team": ["Le site est absent de son équipe actuelle", "Die Website fehlt im aktuellen Team", "El sitio no figura en su equipo actual", "Il sito non è presente nel team attuale"],
  "Settings changed during this request. Try again.": [
    "Les paramètres ont changé pendant cette demande. Réessayez.",
    "Die Einstellungen wurden während dieser Anfrage geändert. Versuche es erneut.",
    "La configuración cambió durante esta solicitud. Inténtalo de nuevo.",
    "Le impostazioni sono cambiate durante questa richiesta. Riprova."
  ],
  "Enter a publishing hostname outside the preview zone": [
    "Saisissez un nom d’hôte de publication en dehors de la zone d’aperçu",
    "Gib einen Hostnamen für die Veröffentlichung außerhalb der Vorschauzone ein",
    "Introduce un nombre de host de publicación fuera de la zona de vista previa",
    "Inserisci un nome host di pubblicazione esterno alla zona di anteprima"
  ],
  "This domain is already mapped": ["Ce domaine est déjà associé", "Diese Domain ist bereits zugeordnet", "Este dominio ya está vinculado", "Questo dominio è già associato"],
  "Custom domain DNS verification is unavailable": [
    "La vérification DNS des domaines personnalisés est indisponible",
    "Die DNS-Überprüfung eigener Domains ist nicht verfügbar",
    "La verificación DNS de dominios personalizados no está disponible",
    "La verifica DNS dei domini personalizzati non è disponibile"
  ],
  "Add a DNS record naming this site's publishing team": [
    "Ajoutez un enregistrement DNS indiquant l’équipe qui publie ce site",
    "Füge einen DNS-Eintrag hinzu, der das für die Veröffentlichung zuständige Team angibt",
    "Añade un registro DNS que identifique al equipo que publica este sitio",
    "Aggiungi un record DNS che identifichi il team che pubblica questo sito"
  ],
  "The DNS ownership record names a different team": [
    "L’enregistrement DNS de vérification du domaine indique une autre équipe",
    "Der DNS-Eintrag zur Inhaberschaft verweist auf ein anderes Team",
    "El registro DNS de propiedad indica otro equipo",
    "Il record DNS di proprietà indica un altro team"
  ],
  "Key request already approved": ["Demande de clé déjà approuvée", "Schlüsselanfrage bereits genehmigt", "Solicitud de clave ya aprobada", "Richiesta di chiave già approvata"],
  "Invalid team ID": ["Identifiant d’équipe invalide", "Ungültige Team-ID", "Identificador de equipo no válido", "ID del team non valido"],
  "Secret required": ["Secret requis", "Geheimwert erforderlich", "Se requiere un secreto", "Segreto richiesto"],
  "Too many active key requests": ["Trop de demandes de clés actives", "Zu viele aktive Schlüsselanfragen", "Demasiadas solicitudes de clave activas", "Troppe richieste di chiavi in corso"],
  "Invalid secret": ["Secret invalide", "Ungültiger Geheimwert", "Secreto no válido", "Segreto non valido"],
  "The team must keep at least one member": ["L’équipe doit compter au moins un membre", "Das Team muss mindestens ein Mitglied haben", "El equipo debe conservar al menos un miembro", "Nel team deve rimanere almeno un membro"],
  "Invalid invitation code": ["Code d’invitation invalide", "Ungültiger Einladungscode", "Código de invitación no válido", "Codice di invito non valido"],
  "Enter a title of at most 1024 bytes": ["Saisissez un titre de 1 024 octets maximum", "Gib einen Titel mit höchstens 1.024 Byte ein", "Introduce un título de hasta 1024 bytes", "Il titolo non può superare i 1.024 byte"],
  "Invalid ticket status": ["Statut de conversation invalide", "Ungültiger Ticketstatus", "Estado de la conversación no válido", "Stato del ticket non valido"],
  "Message is empty": ["Le message est vide", "Die Nachricht ist leer", "El mensaje está vacío", "Il messaggio è vuoto"],
  "Message required": ["Message requis", "Nachricht erforderlich", "Se requiere un mensaje", "Messaggio richiesto"],
  "Invalid analytics view": ["Vue statistique invalide", "Ungültige Statistikansicht", "Vista de estadísticas no válida", "Vista delle statistiche non valida"],
  "Invalid analytics view field": ["Champ de vue statistique invalide", "Ungültiges Feld in der Statistikansicht", "Campo de vista de estadísticas no válido", "Campo della vista delle statistiche non valido"],
  "Invalid view name": ["Nom de vue invalide", "Ungültiger Ansichtsname", "Nombre de vista no válido", "Nome della vista non valido"],
  "Expected a list": ["Une liste est requise", "Liste erwartet", "Se esperaba una lista", "È richiesto un elenco"],
  "Expected text in list": ["La liste doit contenir du texte", "Text in der Liste erwartet", "Se esperaba texto en la lista", "L’elenco deve contenere testo"],
  "Invalid date": ["Date invalide", "Ungültiges Datum", "Fecha no válida", "Data non valida"],
  "Invalid granularity": ["Granularité invalide", "Ungültige Zeitauflösung", "Agrupación temporal no válida", "Granularità non valida"],
  "Invalid analytics request": ["Demande de statistiques invalide", "Ungültige Statistikanfrage", "Solicitud de estadísticas no válida", "Richiesta di statistiche non valida"],
  "Analytics is unavailable": ["Les statistiques sont indisponibles", "Statistiken sind nicht verfügbar", "Las estadísticas no están disponibles", "Le statistiche non sono disponibili"],
  "Select at least one site": ["Sélectionnez au moins un site", "Wähle mindestens eine Website aus", "Selecciona al menos un sitio", "Seleziona almeno un sito"],
  "Invalid site": ["Site invalide", "Ungültige Website", "Sitio no válido", "Sito non valido"],
  "Select a range of up to 90 days": ["Sélectionnez une période de 90 jours maximum", "Wähle einen Zeitraum von höchstens 90 Tagen aus", "Selecciona un intervalo de hasta 90 días", "Seleziona un intervallo di massimo 90 giorni"],
  "Invalid grouping column": ["Colonne de regroupement invalide", "Ungültige Gruppierungsspalte", "Columna de agrupación no válida", "Colonna di raggruppamento non valida"],
  "Invalid filters": ["Filtres invalides", "Ungültige Filter", "Filtros no válidos", "Filtri non validi"],
  "Invalid filter column": ["Colonne de filtre invalide", "Ungültige Filterspalte", "Columna de filtro no válida", "Colonna del filtro non valida"],
  "Analytics response too large": ["Réponse du service de statistiques trop volumineuse", "Die Antwort des Statistikdienstes ist zu groß", "La respuesta de estadísticas es demasiado grande", "La risposta del servizio di statistiche è troppo grande"],
  "WebAuthn request could not be completed": ["La demande WebAuthn n’a pas pu aboutir", "Die WebAuthn-Anfrage konnte nicht abgeschlossen werden", "No se pudo completar la solicitud de WebAuthn", "Impossibile completare la richiesta WebAuthn"],
  "IndieAuth is disabled for this site": ["IndieAuth est désactivé pour ce site", "IndieAuth ist für diese Website deaktiviert", "IndieAuth está desactivado para este sitio", "IndieAuth è disattivato per questo sito"],
  "A valid PKCE challenge is required": ["Le paramètre code_challenge de PKCE est manquant ou invalide", "Eine gültige PKCE-Challenge ist erforderlich", "Se requiere un desafío PKCE válido", "È richiesto un parametro code_challenge PKCE valido"],
  "Invalid client_id": ["Paramètre client_id invalide", "Ungültige client_id", "Parámetro client_id no válido", "Parametro client_id non valido"],
  "Invalid redirect_uri": ["Paramètre redirect_uri invalide", "Ungültige redirect_uri", "Parámetro redirect_uri no válido", "Parametro redirect_uri non valido"],
  "The redirect_uri is not registered by the client": ["Le client n’a pas enregistré cette valeur de redirect_uri", "Der Client hat diese redirect_uri nicht registriert", "El cliente no ha registrado la dirección indicada en redirect_uri", "Il client non ha registrato questo valore di redirect_uri"],
  "Invalid authorization request": ["Demande d’autorisation invalide", "Ungültige Autorisierungsanfrage", "Solicitud de autorización no válida", "Richiesta di autorizzazione non valida"],
  "This account does not own the site": ["Ce compte n’est pas propriétaire du site", "Diese Website gehört nicht zu diesem Konto", "El sitio no pertenece a esta cuenta", "Il sito non appartiene a questo account"],
  "Unknown or expired authorization code": ["Code d’autorisation inconnu ou expiré", "Unbekannter oder abgelaufener Autorisierungscode", "Código de autorización desconocido o caducado", "Codice di autorizzazione sconosciuto o scaduto"],
  "Authorization code binding or PKCE verification failed": [
    "Échec de la liaison du code d’autorisation ou de la vérification PKCE",
    "Die Bindung des Autorisierungscodes oder die PKCE-Prüfung ist fehlgeschlagen",
    "Falló la vinculación del código de autorización o la verificación PKCE",
    "Associazione del codice di autorizzazione o verifica PKCE non riuscita"
  ],
  "The authorized identity changed": ["L’identité autorisée a changé", "Die autorisierte Identität hat sich geändert", "La identidad autorizada ha cambiado", "L’identità autorizzata è cambiata"],
  "Authorization code was already used": ["Ce code d’autorisation a déjà été utilisé", "Der Autorisierungscode wurde bereits verwendet", "El código de autorización ya se ha utilizado", "Il codice di autorizzazione è già stato utilizzato"],
  "The authorization service is read-only": ["Le service d’autorisation est en lecture seule", "Der Autorisierungsdienst ist schreibgeschützt", "El servicio de autorización es de solo lectura", "Il servizio di autorizzazione è in sola lettura"],
  "Malformed authorization request": ["Demande d’autorisation mal formée", "Fehlerhafte Autorisierungsanfrage", "Solicitud de autorización mal formada", "Richiesta di autorizzazione in formato errato"],
  "Expected authorization_code": ["Valeur authorization_code attendue", "authorization_code erwartet", "Se esperaba authorization_code", "È richiesto authorization_code"],
  "Missing authorization code": ["Code d’autorisation manquant", "Autorisierungscode fehlt", "Falta el código de autorización", "Codice di autorizzazione mancante"],
  "Use the authorization endpoint for sign-in": [
    "Utilisez le point de terminaison d’autorisation pour vous connecter",
    "Verwende zur Anmeldung den Autorisierungsendpunkt",
    "Usa el punto de conexión de autorización para iniciar sesión",
    "Usa l’endpoint di autorizzazione per accedere"
  ],
  "Token lookup failed": ["Échec de la recherche du jeton", "Token konnte nicht abgerufen werden", "No se pudo obtener el token", "Ricerca del token non riuscita"],
  "Identity lookup failed": ["Échec de la recherche d’identité", "Identität konnte nicht ermittelt werden", "No se pudo obtener la identidad", "Ricerca dell’identità non riuscita"],
  "Bad Request": ["Requête incorrecte", "Ungültige Anfrage", "Solicitud incorrecta", "Richiesta non valida"],
  "Unauthorized": ["Authentification requise", "Anmeldung erforderlich", "Se requiere autenticación", "Autenticazione richiesta"],
  "Forbidden": ["Accès interdit", "Zugriff verweigert", "Acceso denegado", "Accesso negato"],
  "Not Found": ["Ressource introuvable", "Nicht gefunden", "Recurso no encontrado", "Risorsa non trovata"],
  "Method Not Allowed": ["Méthode non autorisée", "Methode nicht erlaubt", "Método no permitido", "Metodo non consentito"],
  "Request Timeout": ["Délai de la demande dépassé", "Zeitüberschreitung der Anfrage", "Tiempo de espera de la solicitud agotado", "Tempo scaduto per la richiesta"],
  "Conflict": ["Conflit", "Konflikt", "Conflicto", "Conflitto"],
  "Payload Too Large": ["Contenu trop volumineux", "Nutzdaten zu groß", "Contenido demasiado grande", "Contenuto troppo grande"],
  "Unprocessable Entity": ["Contenu impossible à traiter", "Inhalt nicht verarbeitbar", "Contenido no procesable", "Contenuto non elaborabile"],
  "Too Many Requests": ["Trop de requêtes", "Zu viele Anfragen", "Demasiadas solicitudes", "Troppe richieste"],
  "Internal Server Error": ["Erreur interne du serveur", "Interner Serverfehler", "Error interno del servidor", "Errore interno del server"],
  "Bad Gateway": ["Réponse invalide de la passerelle", "Ungültige Gateway-Antwort", "La puerta de enlace recibió una respuesta no válida", "Risposta del gateway non valida"],
  "Service Unavailable": ["Service indisponible", "Dienst nicht verfügbar", "Servicio no disponible", "Servizio non disponibile"],
  "Gateway Timeout": ["Délai de la passerelle dépassé", "Zeitüberschreitung am Gateway", "Tiempo de espera de la puerta de enlace agotado", "Tempo scaduto per il gateway"],
  "Failed to fetch": ["Échec de la requête réseau", "Netzwerkanfrage fehlgeschlagen", "No se pudo completar la solicitud de red", "Richiesta di rete non riuscita"],
  "NetworkError when attempting to fetch resource.": ["Une erreur réseau a empêché le chargement de la ressource.", "Netzwerkfehler beim Abrufen der Ressource.", "Error de red al obtener el recurso.", "Errore di rete durante il recupero della risorsa."],
  "Load failed": ["Échec du chargement", "Laden fehlgeschlagen", "Error de carga", "Caricamento non riuscito"]
});
