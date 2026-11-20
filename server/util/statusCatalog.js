// Every service the app can follow: the companies that say how their services are on an official status page the
// app reads (the common format, statuspage: /api/v2/summary.json, or the big ones' own formats). Pix is told by the
// payment companies that publish the state of their own Pix. Anything else the user adds by hand (customServices).
// site: where the logo comes from when the status page does not have a good one; icon: the logo's own address, when
// the site is slow or fails to give it.

const page = (id, name, category, url, extra = {}) => ({id, name, category, type: "statuspage", url, ...extra});
// statusLogo false: the logo only from the provider's site (the IODA page would give every provider IODA's logo)
const isp = (id, name, entities, site, extra = {}) =>
    ({id, name, category: "internet", type: "ioda", entities, url: "https://ioda.inetintel.cc.gatech.edu/" + entities[0], site, statusLogo: false, ...extra});
const meta = (id, name, category, org, site, extra = {}) =>
    ({id, name, category, type: "meta", org, url: "https://metastatus.com/#" + org, site, ...extra});

// The payment companies whose status pages have their Pix in them
export const PIX_SOURCES = [
    {name: "PagBank", url: "https://status.pagbank.com.br"},
    {name: "Asaas", url: "https://status.asaas.com"},
    {name: "Efí", url: "https://status.sejaefi.com.br"},
    {name: "Cielo", url: "https://status.cielo.com.br"},
    {name: "iugu", url: "https://status.iugu.com"},
    {name: "Pagar.me", url: "https://status.pagar.me"},
    {name: "EBANX", url: "https://status.ebanx.com"},
    {name: "Stark Bank", url: "https://status.starkbank.com"},
    {name: "Transfeera", url: "https://status.transfeera.com"},
    {name: "Zoop", url: "https://status.zoop.com.br"}
];

export const STATUS_CATALOG = [

    // Internet providers (IODA, Georgia Tech, from each provider's networks): no provider publishes its own status, so this
    // is what tells "my provider is down" apart from "only this service is down"
    isp("vivo", "Vivo (Brasil)", ["asn/26599", "asn/18881"], "https://www.vivo.com.br",
        {popular: true, icon: "https://vivo.com.br/content/dam/vivo-sites/vivo-com-br/favicon.ico"}),
    isp("claro", "Claro (Brasil)", ["asn/28573", "asn/4230"], "https://www.claro.com.br", {popular: true}),
    isp("tim", "TIM (Brasil)", ["asn/26615"], "https://www.tim.com.br", {popular: true}),
    isp("oi", "Oi / V.tal (Brasil)", ["asn/7738", "asn/8167"], "https://www.oi.com.br"),
    isp("algar", "Algar Telecom (Brasil)", ["asn/16735"], "https://algartelecom.com.br"),
    isp("brisanet", "Brisanet (Brasil)", ["asn/28126"], "https://www.brisanet.com.br"),
    isp("starlink", "Starlink", ["asn/14593"], "https://www.starlink.com", {popular: true}),
    isp("comcast", "Xfinity / Comcast (EUA)", ["asn/7922"], "https://www.xfinity.com"),
    isp("atandt", "AT&T (EUA)", ["asn/7018"], "https://www.att.com"),
    isp("verizon", "Verizon (EUA)", ["asn/701"], "https://www.verizon.com"),
    isp("spectrum", "Spectrum (EUA)", ["asn/20115"], "https://www.spectrum.com"),
    isp("tmobileus", "T-Mobile (EUA)", ["asn/21928"], "https://www.t-mobile.com"),
    isp("meo", "MEO (Portugal)", ["asn/3243"], "https://www.meo.pt"),
    isp("nos", "NOS (Portugal)", ["asn/2860"], "https://www.nos.pt"),
    isp("vodafonept", "Vodafone (Portugal)", ["asn/12353"], "https://www.vodafone.pt"),
    isp("movistares", "Movistar (Espanha)", ["asn/3352"], "https://www.movistar.es"),
    isp("orangees", "Orange (Espanha)", ["asn/12479"], "https://www.orange.es"),
    isp("telekomde", "Telekom (Alemanha)", ["asn/3320"], "https://www.telekom.de"),
    isp("vodafonede", "Vodafone (Alemanha)", ["asn/3209"], "https://www.vodafone.de"),
    isp("orangefr", "Orange (França)", ["asn/3215"], "https://www.orange.fr"),
    isp("btuk", "BT (Reino Unido)", ["asn/2856"], "https://www.bt.com"),
    isp("virginmedia", "Virgin Media (Reino Unido)", ["asn/5089"], "https://www.virginmedia.com"),
    isp("telmex", "Telmex (México)", ["asn/8151"], "https://telmex.com"),
    isp("movistarar", "Movistar (Argentina)", ["asn/22927"], "https://www.movistar.com.ar"),
    isp("personalar", "Personal / Telecom (Argentina)", ["asn/7303"], "https://www.personal.com.ar"),
    isp("entelcl", "Entel (Chile)", ["asn/27651"], "https://www.entel.cl"),
    isp("vtr", "VTR (Chile)", ["asn/22047"], "https://vtr.com"),
    isp("movistarpe", "Movistar (Peru)", ["asn/6147"], "https://www.movistar.com.pe"),
    isp("clarope", "Claro (Peru)", ["asn/12252"], "https://www.claro.com.pe"),
    isp("claroco", "Claro (Colômbia)", ["asn/10620"], "https://www.claro.com.co"),
    isp("tigoune", "Tigo UNE (Colômbia)", ["asn/13489"], "https://www.tigo.com.co"),
    isp("movistarco", "Movistar (Colômbia)", ["asn/3816"], "https://www.movistar.co"),
    isp("antel", "Antel (Uruguai)", ["asn/6057"], "https://www.antel.com.uy"),
    isp("movistaruy", "Movistar (Uruguai)", ["asn/19422"], "https://www.movistar.com.uy"),
    isp("clarodo", "Claro (República Dominicana)", ["asn/6400"], "https://www.claro.com.do"),

    // Pix, as the payment companies tell it
    {id: "pix", name: "Pix", category: "payments", type: "pix", url: "https://www.bcb.gov.br/estabilidadefinanceira/pix", site: "https://www.bcb.gov.br", popular: true},

    // The big ones, each with its own format
    {id: "googleworkspace", name: "Google Workspace (Gmail, Drive, Meet)", category: "communication", type: "google", url: "https://www.google.com/appsstatus/dashboard/", feed: "https://www.google.com/appsstatus/dashboard/incidents.json", site: "https://workspace.google.com", popular: true},
    {id: "apple", name: "Apple (iCloud, App Store)", category: "home", type: "apple", url: "https://www.apple.com/support/systemstatus/", site: "https://www.apple.com", popular: true},
    {id: "microsoft", name: "Microsoft (Outlook, OneDrive, Teams)", category: "communication", type: "microsoft", url: "https://status.cloud.microsoft/", site: "https://www.microsoft.com", popular: true},
    {id: "playstation", name: "PlayStation Network", category: "games", type: "playstation", url: "https://status.playstation.com/", site: "https://www.playstation.com", popular: true},
    {id: "slack", name: "Slack", category: "communication", type: "slack", url: "https://slack-status.com/", site: "https://slack.com"},
    {id: "aws", name: "Amazon Web Services", category: "cloud", type: "aws", url: "https://health.aws.amazon.com/health/status", site: "https://aws.amazon.com"},
    {id: "googlecloud", name: "Google Cloud", category: "cloud", type: "google", url: "https://status.cloud.google.com/", feed: "https://status.cloud.google.com/incidents.json", site: "https://cloud.google.com"},

    // Meta's business products (not the WhatsApp, Instagram and Facebook apps themselves: Meta publishes those only
    // when everything is down at once, and then every Meta product here shows it)
    meta("whatsappbusiness", "WhatsApp Business (plataforma e API)", "communication", "whatsapp-business-api", "https://business.whatsapp.com", {popular: true}),
    meta("messenger", "Messenger (plataforma para empresas)", "communication", "messenger", "https://www.messenger.com"),
    meta("instagrammessaging", "Instagram Direct (API para empresas)", "communication", "ig-messenger", "https://www.instagram.com"),
    meta("facebooklogin", "Login com Facebook", "security", "facebook-login", "https://www.facebook.com"),
    meta("metabusiness", "Meta Business Suite", "marketing", "fbs", "https://business.facebook.com"),
    meta("facebookads", "Gerenciador de Anúncios do Facebook", "marketing", "ads-manager", "https://www.facebook.com"),
    meta("instagramboost", "Impulsionar no Instagram", "marketing", "ig-boost", "https://www.instagram.com"),
    meta("messagingads", "Anúncios para mensagens (Meta)", "marketing", "ctx", "https://www.meta.com"),
    meta("metashops", "Lojas do Facebook e Instagram", "shopping", "fb-ig-shops", "https://www.facebook.com"),
    meta("metacatalog", "Catálogo (Meta Commerce)", "shopping", "catalog", "https://www.facebook.com"),
    meta("metamarketingapi", "Marketing API (Meta)", "cloud", "marketing-api", "https://developers.facebook.com"),
    meta("metagraphapi", "Graph API (Meta)", "cloud", "graph-api", "https://developers.facebook.com"),
    meta("metaaudience", "Meta Audience Network", "marketing", "audience-network", "https://www.meta.com"),
    meta("metaadmin", "Meta Admin Center", "productivity", "admin-center", "https://www.meta.com"),
    meta("metahorizon", "Meta Horizon (gerenciar óculos Quest)", "games", "device-manager", "https://www.meta.com"),
    meta("metaadstransparency", "Transparência de anúncios (Meta)", "marketing", "ads-transparency", "https://www.meta.com"),
    meta("metadatatransparency", "Transparência de dados (Meta)", "security", "data-transparency", "https://www.meta.com"),

    // Social networks and communities
    page("discord", "Discord", "social", "https://discordstatus.com", {popular: true}),
    page("reddit", "Reddit", "social", "https://www.redditstatus.com", {popular: true}),
    page("linkedin", "LinkedIn", "social", "https://www.linkedin-status.com", {site: "https://www.linkedin.com"}),
    page("pinterest", "Pinterest", "social", "https://www.pintereststatus.com", {site: "https://www.pinterest.com"}),
    {id: "bluesky", name: "Bluesky", category: "social", type: "instatus", url: "https://status.bsky.app", site: "https://bsky.app"},
    page("medium", "Medium", "social", "https://status.medium.com", {site: "https://medium.com"}),
    page("substack", "Substack", "social", "https://status.substack.com", {site: "https://substack.com"}),
    page("patreon", "Patreon", "social", "https://status.patreon.com", {site: "https://www.patreon.com"}),
    page("wattpad", "Wattpad", "social", "https://status.wattpad.com", {site: "https://www.wattpad.com"}),
    page("strava", "Strava", "social", "https://status.strava.com", {site: "https://www.strava.com"}),
    page("trustpilot", "Trustpilot", "social", "https://status.trustpilot.com", {site: "https://www.trustpilot.com"}),

    // Video and music
    {id: "netflix", name: "Netflix", category: "video", type: "netflix", url: "https://help.netflix.com/pt/is-netflix-down", site: "https://www.netflix.com", popular: true},
    page("twitch", "Twitch", "video", "https://status.twitch.com", {popular: true, site: "https://www.twitch.tv"}),
    page("vimeo", "Vimeo", "video", "https://www.vimeostatus.com", {site: "https://vimeo.com"}),
    page("dailymotion", "Dailymotion", "video", "https://status.dailymotion.com", {site: "https://www.dailymotion.com"}),
    page("plex", "Plex", "video", "https://status.plex.tv", {site: "https://www.plex.tv"}),
    page("streamyard", "StreamYard", "video", "https://status.streamyard.com", {site: "https://streamyard.com"}),
    page("sonos", "Sonos", "video", "https://status.sonos.com", {site: "https://www.sonos.com"}),

    // Games
    page("epicgames", "Epic Games (Fortnite)", "games", "https://status.epicgames.com", {popular: true, site: "https://store.epicgames.com"}),
    {id: "xbox", name: "Xbox (Xbox network)", category: "games", type: "xbox", url: "https://support.xbox.com/pt-BR/xbox-live-status", site: "https://www.xbox.com", popular: true},
    {id: "nintendo", name: "Nintendo Switch Online", category: "games", type: "nintendo", url: "https://www.nintendo.co.jp/netinfo/pt_BR/index.html", site: "https://www.nintendo.com"},
    {id: "lol", name: "League of Legends (servidor BR)", category: "games", type: "riot", feed: "https://lol.secure.dyn.riotcdn.net/channels/public/x/status/br1.json",
        url: "https://status.riotgames.com/lol?region=br1&locale=pt_BR", site: "https://www.leagueoflegends.com", popular: true},
    {id: "valorant", name: "Valorant (servidor BR)", category: "games", type: "riot", feed: "https://valorant.secure.dyn.riotcdn.net/channels/public/x/status/br.json",
        url: "https://status.riotgames.com/valorant?region=br&locale=pt_BR", site: "https://playvalorant.com"},
    page("geforcenow", "GeForce NOW", "games", "https://status.geforcenow.com", {site: "https://www.nvidia.com"}),
    page("hypixel", "Hypixel (Minecraft)", "games", "https://status.hypixel.net", {site: "https://hypixel.net"}),
    page("zwift", "Zwift", "games", "https://status.zwift.com", {site: "https://www.zwift.com"}),
    page("razer", "Razer", "games", "https://status.razer.com", {site: "https://www.razer.com"}),
    page("xsolla", "Xsolla", "games", "https://status.xsolla.com", {site: "https://xsolla.com"}),

    // Artificial intelligence
    page("openai", "ChatGPT (OpenAI)", "ai", "https://status.openai.com", {popular: true, site: "https://chatgpt.com"}),
    page("claude", "Claude", "ai", "https://status.claude.com", {popular: true, site: "https://claude.ai"}),
    page("perplexity", "Perplexity", "ai", "https://status.perplexity.com", {site: "https://www.perplexity.ai"}),
    page("cursor", "Cursor", "ai", "https://status.cursor.com", {site: "https://cursor.com"}),
    page("mistral", "Mistral AI", "ai", "https://status.mistral.ai", {site: "https://mistral.ai"}),
    page("poe", "Poe", "ai", "https://status.poe.com", {site: "https://poe.com"}),
    page("elevenlabs", "ElevenLabs", "ai", "https://status.elevenlabs.io", {site: "https://elevenlabs.io"}),
    page("runway", "Runway", "ai", "https://status.runwayml.com", {site: "https://runwayml.com"}),
    page("lovable", "Lovable", "ai", "https://status.lovable.dev", {site: "https://lovable.dev"}),
    page("bolt", "Bolt.new", "ai", "https://status.bolt.new", {site: "https://bolt.new"}),
    page("windsurf", "Windsurf", "ai", "https://status.windsurf.com", {site: "https://windsurf.com"}),
    page("replit", "Replit", "ai", "https://status.replit.com", {site: "https://replit.com"}),

    // Calls and messages at work
    page("zoom", "Zoom", "communication", "https://www.zoomstatus.com", {popular: true, site: "https://zoom.us"}),
    page("loom", "Loom", "communication", "https://loom.status.atlassian.com", {site: "https://www.loom.com"}),
    page("twilio", "Twilio (SendGrid)", "communication", "https://status.twilio.com", {site: "https://www.twilio.com"}),
    page("blip", "Blip", "communication", "https://status.blip.ai", {site: "https://www.blip.ai"}),
    page("tawkto", "tawk.to", "communication", "https://status.tawk.to", {site: "https://www.tawk.to"}),

    // Work and organization
    page("notion", "Notion", "productivity", "https://www.notion-status.com", {popular: true, site: "https://www.notion.so"}),
    page("trello", "Trello", "productivity", "https://trello.status.atlassian.com", {site: "https://trello.com"}),
    page("jira", "Jira", "productivity", "https://jira-software.status.atlassian.com", {site: "https://www.atlassian.com/software/jira"}),
    page("atlassian", "Atlassian", "productivity", "https://status.atlassian.com", {site: "https://www.atlassian.com"}),
    page("asana", "Asana", "productivity", "https://status.asana.com", {site: "https://asana.com"}),
    page("monday", "monday.com", "productivity", "https://status.monday.com", {site: "https://monday.com"}),
    page("clickup", "ClickUp", "productivity", "https://status.clickup.com", {site: "https://clickup.com"}),
    page("miro", "Miro", "productivity", "https://status.miro.com", {site: "https://miro.com"}),
    page("linear", "Linear", "productivity", "https://linearstatus.com", {site: "https://linear.app"}),
    page("airtable", "Airtable", "productivity", "https://status.airtable.com", {site: "https://www.airtable.com"}),
    page("smartsheet", "Smartsheet", "productivity", "https://status.smartsheet.com", {site: "https://www.smartsheet.com"}),
    page("coda", "Coda", "productivity", "https://status.coda.io", {site: "https://coda.io"}),
    page("pipefy", "Pipefy", "productivity", "https://status.pipefy.com", {site: "https://www.pipefy.com"}),
    page("typeform", "Typeform", "productivity", "https://status.typeform.com", {site: "https://www.typeform.com"}),
    page("grammarly", "Grammarly", "productivity", "https://status.grammarly.com", {site: "https://www.grammarly.com"}),
    page("zapier", "Zapier", "productivity", "https://status.zapier.com", {site: "https://zapier.com"}),
    page("make", "Make", "productivity", "https://status.make.com", {site: "https://www.make.com"}),
    page("ifttt", "IFTTT", "productivity", "https://status.ifttt.com", {site: "https://ifttt.com"}),
    page("pontomais", "Pontomais", "productivity", "https://status.pontomais.com.br", {site: "https://pontomais.com.br"}),
    page("octadesk", "Octadesk", "communication", "https://status.octadesk.com", {site: "https://www.octadesk.com"}),
    page("serasa", "Serasa Experian (empresas)", "security", "https://status.serasaexperian.com.br", {site: "https://www.serasaexperian.com.br"}),
    page("clicksign", "Clicksign", "productivity", "https://status.clicksign.com", {site: "https://www.clicksign.com"}),
    page("pandadoc", "PandaDoc", "productivity", "https://status.pandadoc.com", {site: "https://www.pandadoc.com"}),
    page("dropboxsign", "Dropbox Sign", "productivity", "https://status.hellosign.com", {site: "https://sign.dropbox.com"}),

    // Files
    page("dropbox", "Dropbox", "files", "https://status.dropbox.com", {popular: true, site: "https://www.dropbox.com"}),
    page("box", "Box", "files", "https://status.box.com", {site: "https://www.box.com"}),
    page("wetransfer", "WeTransfer", "files", "https://status.wetransfer.com", {site: "https://wetransfer.com"}),
    page("wasabi", "Wasabi", "files", "https://status.wasabi.com", {site: "https://wasabi.com"}),

    // Design and sites
    page("canva", "Canva", "sites", "https://www.canvastatus.com", {popular: true, site: "https://www.canva.com"}),
    page("figma", "Figma", "sites", "https://status.figma.com", {site: "https://www.figma.com"}),
    page("wix", "Wix", "sites", "https://status.wix.com", {site: "https://www.wix.com"}),
    page("squarespace", "Squarespace", "sites", "https://status.squarespace.com", {site: "https://www.squarespace.com"}),
    page("webflow", "Webflow", "sites", "https://status.webflow.com", {site: "https://webflow.com"}),
    page("bubble", "Bubble", "sites", "https://status.bubble.io", {site: "https://bubble.io"}),
    page("godaddy", "GoDaddy", "sites", "https://status.godaddy.com", {site: "https://www.godaddy.com"}),
    page("hostinger", "Hostinger", "sites", "https://statuspage.hostinger.com", {site: "https://www.hostinger.com"}),
    page("bitly", "Bitly", "sites", "https://status.bitly.com", {site: "https://bitly.com"}),

    // Online stores
    page("shopify", "Shopify", "shopping", "https://www.shopifystatus.com", {site: "https://www.shopify.com"}),
    page("nuvemshop", "Nuvemshop", "shopping", "https://status.nuvemshop.com.br", {site: "https://www.nuvemshop.com.br"}),
    page("vtex", "VTEX", "shopping", "https://status.vtex.com", {site: "https://vtex.com"}),
    page("lojaintegrada", "Loja Integrada", "shopping", "https://status.lojaintegrada.com.br", {site: "https://lojaintegrada.com.br"}),
    page("tray", "Tray", "shopping", "https://status.tray.com.br", {site: "https://www.tray.com.br"}),
    page("yampi", "Yampi", "shopping", "https://status.yampi.com.br", {site: "https://www.yampi.com.br"}),
    page("bigcommerce", "BigCommerce", "shopping", "https://status.bigcommerce.com", {site: "https://www.bigcommerce.com"}),
    page("bling", "Bling", "shopping", "https://status.bling.com.br", {site: "https://www.bling.com.br"}),
    page("intelipost", "Intelipost", "shopping", "https://uptime.intelipost.com.br", {site: "https://www.intelipost.com.br"}),
    page("qive", "Qive", "shopping", "https://status.qive.com.br", {site: "https://qive.com.br"}),

    // Payments and banks
    page("mercadopago", "Mercado Pago", "payments", "https://status.mercadopago.com", {popular: true, site: "https://www.mercadopago.com.br"}),
    page("pagbank", "PagBank (PagSeguro)", "payments", "https://status.pagbank.com.br", {popular: true, site: "https://pagbank.com.br"}),
    page("starkbank", "Stark Bank", "payments", "https://status.starkbank.com", {site: "https://starkbank.com"}),
    page("transfeera", "Transfeera", "payments", "https://status.transfeera.com", {site: "https://transfeera.com"}),
    page("zoop", "Zoop", "payments", "https://status.zoop.com.br", {site: "https://zoop.com.br"}),
    page("caju", "Caju", "payments", "https://status.caju.com.br", {site: "https://www.caju.com.br"}),
    page("cielo", "Cielo", "payments", "https://status.cielo.com.br", {site: "https://www.cielo.com.br"}),
    page("asaas", "Asaas", "payments", "https://status.asaas.com", {site: "https://www.asaas.com"}),
    page("pagarme", "Pagar.me", "payments", "https://status.pagar.me", {site: "https://pagar.me"}),
    page("efi", "Efí (Gerencianet)", "payments", "https://status.sejaefi.com.br", {site: "https://sejaefi.com.br"}),
    page("iugu", "iugu", "payments", "https://status.iugu.com", {site: "https://www.iugu.com"}),
    page("ebanx", "EBANX", "payments", "https://status.ebanx.com", {site: "https://www.ebanx.com"}),
    page("kiwify", "Kiwify", "payments", "https://status.kiwify.com.br", {site: "https://kiwify.com.br"}),
    page("wise", "Wise", "payments", "https://status.wise.com", {site: "https://wise.com"}),
    page("payoneer", "Payoneer", "payments", "https://status.payoneer.com", {site: "https://www.payoneer.com"}),
    page("monzo", "Monzo", "payments", "https://monzo.statuspage.io", {site: "https://monzo.com"}),
    page("sumup", "SumUp", "payments", "https://status.sumup.com", {site: "https://www.sumup.com"}),
    page("clover", "Clover", "payments", "https://status.clover.com", {site: "https://www.clover.com"}),
    page("toast", "Toast", "payments", "https://status.toasttab.com", {site: "https://pos.toasttab.com"}),
    page("lightspeed", "Lightspeed", "payments", "https://status.lightspeedhq.com", {site: "https://www.lightspeedhq.com"}),
    page("chargebee", "Chargebee", "payments", "https://status.chargebee.com", {site: "https://www.chargebee.com"}),
    page("recurly", "Recurly", "payments", "https://status.recurly.com", {site: "https://recurly.com"}),

    // Crypto
    page("coinbase", "Coinbase", "crypto", "https://status.coinbase.com", {site: "https://www.coinbase.com"}),
    page("kraken", "Kraken", "crypto", "https://status.kraken.com", {site: "https://www.kraken.com"}),
    page("bitso", "Bitso", "crypto", "https://status.bitso.com", {site: "https://bitso.com"}),
    page("foxbit", "Foxbit", "crypto", "https://status.foxbit.com", {site: "https://foxbit.com.br"}),
    page("cryptocom", "Crypto.com", "crypto", "https://status.crypto.com", {site: "https://crypto.com"}),
    page("blockchaincom", "Blockchain.com", "crypto", "https://status.blockchain.com", {site: "https://www.blockchain.com"}),
    page("ledger", "Ledger", "crypto", "https://status.ledger.com", {site: "https://www.ledger.com"}),
    page("etherscan", "Etherscan", "crypto", "https://status.etherscan.io", {site: "https://etherscan.io"}),

    // Email and marketing
    page("hubspot", "HubSpot", "marketing", "https://status.hubspot.com", {site: "https://www.hubspot.com"}),
    page("rdstation", "RD Station", "marketing", "https://status.rdstation.com", {site: "https://www.rdstation.com"}),
    page("brevo", "Brevo", "marketing", "https://status.brevo.com", {site: "https://www.brevo.com"}),
    page("mailerlite", "MailerLite", "marketing", "https://status.mailerlite.com", {site: "https://www.mailerlite.com"}),
    page("mailgun", "Mailgun", "marketing", "https://status.mailgun.com", {site: "https://www.mailgun.com"}),
    page("kit", "Kit (ConvertKit)", "marketing", "https://status.kit.com", {site: "https://kit.com"}),
    page("activecampaign", "ActiveCampaign", "marketing", "https://status.activecampaign.com", {site: "https://www.activecampaign.com"}),
    page("klaviyo", "Klaviyo", "marketing", "https://status.klaviyo.com", {site: "https://www.klaviyo.com"}),
    page("beehiiv", "beehiiv", "marketing", "https://www.beehiivstatus.com", {site: "https://www.beehiiv.com"}),
    page("buffer", "Buffer", "marketing", "https://status.buffer.com", {site: "https://buffer.com"}),
    page("hootsuite", "Hootsuite", "marketing", "https://status.hootsuite.com", {site: "https://www.hootsuite.com"}),
    page("later", "Later", "marketing", "https://status.later.com", {site: "https://later.com"}),

    // Learning
    page("duolingo", "Duolingo", "education", "https://status.duolingo.com", {popular: true, site: "https://www.duolingo.com"}),
    page("coursera", "Coursera", "education", "https://status.coursera.org", {site: "https://www.coursera.org"}),
    page("udemy", "Udemy", "education", "https://status.udemy.com", {site: "https://www.udemy.com"}),
    page("khanacademy", "Khan Academy", "education", "https://status.khanacademy.org", {site: "https://www.khanacademy.org"}),
    page("brainly", "Brainly", "education", "https://status.brainly.com", {site: "https://brainly.com.br"}),
    page("kahoot", "Kahoot!", "education", "https://status.kahoot.com", {site: "https://kahoot.com"}),
    page("canvaslms", "Canvas (Instructure)", "education", "https://status.instructure.com", {site: "https://www.instructure.com"}),
    page("blackboard", "Blackboard", "education", "https://status.blackboard.com", {site: "https://www.anthology.com"}),

    // Home and devices
    page("ring", "Ring", "home", "https://status.ring.com", {site: "https://ring.com"}),
    page("smartthings", "SmartThings", "home", "https://status.smartthings.com", {site: "https://www.smartthings.com"}),
    page("homeassistant", "Home Assistant", "home", "https://status.home-assistant.io", {site: "https://www.home-assistant.io"}),
    page("nabucasa", "Nabu Casa", "home", "https://status.nabucasa.com", {site: "https://www.nabucasa.com"}),
    page("ecobee", "ecobee", "home", "https://status.ecobee.com", {site: "https://www.ecobee.com"}),
    page("logitech", "Logitech", "home", "https://status.logitech.com", {site: "https://www.logitech.com"}),
    page("ubiquiti", "Ubiquiti (UniFi)", "home", "https://status.ui.com", {site: "https://ui.com"}),

    // Passwords and security
    page("onepassword", "1Password", "security", "https://status.1password.com", {site: "https://1password.com"}),
    page("lastpass", "LastPass", "security", "https://status.lastpass.com", {site: "https://www.lastpass.com"}),
    page("proton", "Proton (Mail, VPN)", "security", "https://status.proton.me", {site: "https://proton.me"}),
    page("tailscale", "Tailscale", "security", "https://status.tailscale.com", {site: "https://tailscale.com"}),
    page("adguard", "AdGuard", "security", "https://status.adguard.com", {site: "https://adguard.com"}),
    page("duo", "Duo", "security", "https://status.duo.com", {site: "https://duo.com"}),
    page("umbrella", "Cisco Umbrella", "security", "https://status.umbrella.cisco.com", {site: "https://umbrella.cisco.com"}),
    page("unico", "Unico", "security", "https://status.unico.io", {site: "https://unico.io"}),

    // Internet, cloud and development
    page("cloudflare", "Cloudflare", "cloud", "https://www.cloudflarestatus.com", {popular: true, site: "https://www.cloudflare.com"}),
    page("github", "GitHub", "cloud", "https://www.githubstatus.com", {popular: true, site: "https://github.com"}),
    page("akamai", "Akamai", "cloud", "https://www.akamaistatus.com", {site: "https://www.akamai.com"}),
    page("digitalocean", "DigitalOcean", "cloud", "https://status.digitalocean.com", {site: "https://www.digitalocean.com"}),
    page("linode", "Linode (Akamai)", "cloud", "https://status.linode.com", {site: "https://www.linode.com"}),
    page("scaleway", "Scaleway", "cloud", "https://status.scaleway.com", {site: "https://www.scaleway.com"}),
    page("vercel", "Vercel", "cloud", "https://www.vercel-status.com", {site: "https://vercel.com"}),
    page("netlify", "Netlify", "cloud", "https://www.netlifystatus.com", {site: "https://www.netlify.com"}),
    page("render", "Render", "cloud", "https://status.render.com", {site: "https://render.com"}),
    page("flyio", "Fly.io", "cloud", "https://status.flyio.net", {site: "https://fly.io"}),
    page("supabase", "Supabase", "cloud", "https://status.supabase.com", {site: "https://supabase.com"}),
    page("mongodb", "MongoDB Atlas", "cloud", "https://status.mongodb.com", {site: "https://www.mongodb.com"}),
    page("docker", "Docker Hub", "cloud", "https://www.dockerstatus.com", {site: "https://www.docker.com"}),
    page("npm", "npm", "cloud", "https://status.npmjs.org", {site: "https://www.npmjs.com"}),
    page("bitbucket", "Bitbucket", "cloud", "https://bitbucket.status.atlassian.com", {site: "https://bitbucket.org"}),
    page("postman", "Postman", "cloud", "https://status.postman.com", {site: "https://www.postman.com"}),
    page("ngrok", "ngrok", "cloud", "https://status.ngrok.com", {site: "https://ngrok.com"}),
    page("cloudinary", "Cloudinary", "cloud", "https://status.cloudinary.com", {site: "https://cloudinary.com"}),
    page("sentry", "Sentry", "cloud", "https://status.sentry.io", {site: "https://sentry.io"}),
    page("newrelic", "New Relic", "cloud", "https://status.newrelic.com", {site: "https://newrelic.com"}),
    page("circleci", "CircleCI", "cloud", "https://status.circleci.com", {site: "https://circleci.com"}),
    page("hashicorp", "HashiCorp", "cloud", "https://status.hashicorp.com", {site: "https://www.hashicorp.com"}),
    page("elastic", "Elastic Cloud", "cloud", "https://status.elastic.co", {site: "https://www.elastic.co"}),
    page("infura", "Infura", "cloud", "https://status.infura.io", {site: "https://www.infura.io"}),
    page("alchemy", "Alchemy", "cloud", "https://status.alchemy.com", {site: "https://www.alchemy.com"})
];

export const STATUS_CATEGORIES = ["internet", "social", "video", "games", "ai", "communication", "productivity", "files", "sites",
    "shopping", "payments", "crypto", "marketing", "education", "home", "security", "cloud"];

// What a new installation follows
export const DEFAULT_STATUS_PAGES = ["googleworkspace", "microsoft", "apple", "pix", "mercadopago", "discord", "openai",
    "playstation", "cloudflare", "github"];

export const MAX_STATUS_PAGES = 60;

const byId = new Map(STATUS_CATALOG.map((entry) => [entry.id, entry]));

export const catalogEntry = (id) => byId.get(id);

// A list of catalog ids, without repeats. Returns the list as text, or null.
export const validateStatusPages = (value) => {
    if (value === "default") return value;
    try {
        const list = JSON.parse(value);
        if (!Array.isArray(list) || list.length > MAX_STATUS_PAGES) return null;
        if (!list.every((id) => typeof id === "string" && byId.has(id))) return null;
        return JSON.stringify([...new Set(list)]);
    } catch {
        return null;
    }
};

export const parseStatusPages = (value) => {
    let ids = DEFAULT_STATUS_PAGES;
    if (value && value !== "default") {
        try {
            ids = JSON.parse(value);
        } catch {
            // the default list
        }
    }
    return ids.map((id) => byId.get(id)).filter(Boolean);
};
