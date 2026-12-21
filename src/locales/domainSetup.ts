import { defineMessages } from "../i18n";

export const { t, rich } = defineMessages({
  "Already in use on xmit": [
    "Déjà utilisé sur xmit",
    "Auf xmit bereits vergeben",
    "Ya se usa en xmit",
    "Già in uso su xmit",
  ],
  "Checking registration and DNS…": [
    "Vérification de l’enregistrement du domaine et de la configuration DNS…",
    "Domainregistrierung und DNS werden geprüft…",
    "Comprobando el registro del dominio y el DNS…",
    "Verifica della registrazione del dominio e dei record DNS…",
  ],
  "{domain} appears to be available. Confirm availability and pricing with a registrar.":
    [
      "{domain} semble disponible. Vérifiez sa disponibilité et son prix auprès d’un bureau d’enregistrement.",
      "{domain} scheint verfügbar zu sein. Prüfe Verfügbarkeit und Preis bei einem Registrar.",
      "Parece que {domain} está disponible. Confirma la disponibilidad y el precio con un registrador.",
      "{domain} sembra disponibile. Verifica la disponibilità e il prezzo presso un registrar.",
    ],
  "{domain} is registered.": [
    "{domain} est enregistré.",
    "{domain} ist registriert.",
    "{domain} está registrado.",
    "{domain} è registrato.",
  ],
  "We couldn’t confirm whether {domain} is registered.": [
    "Nous n’avons pas pu vérifier si {domain} est enregistré.",
    "Wir konnten nicht feststellen, ob {domain} registriert ist.",
    "No hemos podido confirmar si {domain} está registrado.",
    "Non è stato possibile verificare se {domain} è registrato.",
  ],
  "Automatic DNS setup with {provider} is unavailable for {host}.": [
    "La configuration DNS automatique avec {provider} est indisponible pour {host}.",
    "Die automatische DNS-Einrichtung bei {provider} ist für {host} nicht verfügbar.",
    "La configuración automática del DNS con {provider} no está disponible para {host}.",
    "La configurazione automatica del DNS con {provider} non è disponibile per {host}.",
  ],
  "Configure *.{host} with {provider}": [
    "Configurer *.{host} avec {provider}",
    "*.{host} bei {provider} einrichten",
    "Configurar *.{host} con {provider}",
    "Configura *.{host} con {provider}",
  ],
  "Automatic setup isn’t available for this domain. You can still configure DNS manually.":
    [
      "La configuration automatique n’est pas disponible pour ce domaine. Vous pouvez configurer le DNS manuellement.",
      "Für diese Domain ist keine automatische Einrichtung verfügbar. Du kannst DNS manuell einrichten.",
      "La configuración automática no está disponible para este dominio. Puedes configurar el DNS manualmente.",
      "La configurazione automatica non è disponibile per questo dominio. Puoi comunque configurare il DNS manualmente.",
    ],
  "Set up the root domain manually with an ALIAS or a flattened CNAME.": [
    "Configurez la racine du domaine manuellement avec un ALIAS ou un CNAME aplati.",
    "Richte die Stammdomain manuell ein. Verwende dafür einen ALIAS-Eintrag oder einen CNAME-Eintrag mit aktiviertem Flattening.",
    "Configura el dominio raíz manualmente con un registro ALIAS o un registro CNAME con aplanamiento.",
    "Per configurare manualmente il dominio radice, usa un record ALIAS oppure un record CNAME con il flattening attivo.",
  ],
  "Configure DNS with {provider}": [
    "Configurer le DNS avec {provider}",
    "DNS bei {provider} einrichten",
    "Configurar el DNS con {provider}",
    "Configura il DNS con {provider}",
  ],
  "Sign in and select a team to configure DNS with {provider}.": [
    "Connectez-vous et choisissez une équipe pour configurer le DNS avec {provider}.",
    "Melde dich an und wähle ein Team aus, um DNS bei {provider} einzurichten.",
    "Inicia sesión y elige un equipo para configurar el DNS con {provider}.",
    "Accedi e seleziona un team per configurare il DNS con {provider}.",
  ],
  "Set up DNS manually": [
    "Configurer le DNS manuellement",
    "DNS manuell einrichten",
    "Configurar el DNS manualmente",
    "Configura il DNS manualmente",
  ],
  "Check again": [
    "Vérifier à nouveau",
    "Erneut prüfen",
    "Volver a comprobar",
    "Verifica di nuovo",
  ],
  "Choose a registrar": [
    "Choisir un bureau d’enregistrement",
    "Registrar auswählen",
    "Elegir un registrador",
    "Scegli un registrar",
  ],
  "Check with a registrar": [
    "Vérifier auprès d’un bureau d’enregistrement",
    "Bei einem Registrar prüfen",
    "Consultar con un registrador",
    "Verifica presso un registrar",
  ],
  "Looking for another domain?": [
    "Vous cherchez un autre domaine ?",
    "Suchst du eine andere Domain?",
    "¿Buscas otro dominio?",
    "Cerchi un altro dominio?",
  ],
  "Ownership verified for team #{team}.": [
    "La propriété du domaine a été vérifiée pour l’équipe nº {team}.",
    "Die Domaininhaberschaft wurde für Team Nr. {team} bestätigt.",
    "Se ha verificado la propiedad del dominio para el equipo n.º {team}.",
    "Proprietà del dominio verificata per il team n. {team}.",
  ],
  "We’re waiting for the DNS records for team #{team}.": [
    "En attente des enregistrements DNS de l’équipe nº {team}.",
    "Wir warten auf die DNS-Einträge für Team Nr. {team}.",
    "Estamos esperando los registros DNS del equipo n.º {team}.",
    "In attesa dei record DNS del team n. {team}.",
  ],
  "DNS setup was cancelled or failed. You can try again or set up DNS manually.":
    [
      "La configuration DNS a été annulée ou a échoué. Vous pouvez réessayer ou configurer le DNS manuellement.",
      "Die DNS-Einrichtung wurde abgebrochen oder ist fehlgeschlagen. Du kannst es erneut versuchen oder DNS manuell einrichten.",
      "La configuración del DNS se canceló o falló. Puedes volver a intentarlo o configurar el DNS manualmente.",
      "La configurazione del DNS è stata annullata o non è riuscita. Puoi riprovare o configurare il DNS manualmente.",
    ],
  "Couldn’t open the DNS provider. Try again or set up DNS manually.": [
    "Impossible d’ouvrir le site du fournisseur DNS. Réessayez ou configurez le DNS manuellement.",
    "Die Seite des DNS-Anbieters konnte nicht geöffnet werden. Versuche es erneut oder richte DNS manuell ein.",
    "No se pudo abrir la página del proveedor de DNS. Vuelve a intentarlo o configura el DNS manualmente.",
    "Impossibile aprire la pagina del provider DNS. Riprova o configura il DNS manualmente.",
  ],
  "Opening {provider}…": [
    "Ouverture de {provider}…",
    "{provider} wird geöffnet…",
    "Abriendo {provider}…",
    "Apertura di {provider}…",
  ],
  "Check the records at your DNS provider before approving the changes.": [
    "Vérifiez les enregistrements chez votre fournisseur DNS avant d’approuver les modifications.",
    "Prüfe die Einträge bei deinem DNS-Anbieter, bevor du die Änderungen bestätigst.",
    "Revisa los registros en la página de tu proveedor de DNS antes de aprobar los cambios.",
    "Controlla i record nel pannello del tuo provider DNS prima di approvare le modifiche.",
  ],
});
