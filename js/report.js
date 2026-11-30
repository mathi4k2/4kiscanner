/* 4kiscan · report.js
 * Informe en texto plano (apto para pegar en un ticket o correo) a partir de las
 * respuestas del cliente y del resultado del evaluador. Sin DOM ni red.
 */
(function () {
  "use strict";
  const K = (globalThis.Kiscan = globalThis.Kiscan || {});

  const LEVEL_LABEL = { ok: "En orden", attention: "Requiere atención", problem: "Hay un problema", wait: "En espera", unknown: "No determinado" };
  const STATUS_LABEL = { ok: "Correcto", warning: "Atención", problem: "Problema", unknown: "Sin datos", info: "Nota" };
  const BASIS_LABEL = { chain: "verificado en la red", declared: "declarado por el cliente", inferred: "inferido" };
  const OWNER_LABEL = { client: "de parte del cliente", provider: "de parte del proveedor" };
  const RATING_LABEL = { correct: "La operación se hizo bien", partially: "Hay puntos a corregir", incorrect: "Hubo un error en la operación", undetermined: "Todavía no se puede determinar" };
  const RECOVER_LABEL = {
    accessible: "Probablemente accesibles",
    depends: "Depende",
    none_needed: "No hay nada que recuperar",
    unlikely: "Poco probable",
    none: "No recuperables",
    wait: "Esperar",
    unknown: "No determinado",
    ok: "En orden",
  };
  const CONFIDENCE_LABEL = { high: "alta", medium: "media", low: "baja" };

  const REPORT_LABELS = {
    en: {
      level: { ok: "In order", attention: "Needs attention", problem: "Problem detected", wait: "Waiting", unknown: "Undetermined" },
      status: { ok: "Correct", warning: "Attention", problem: "Problem", unknown: "No data", info: "Note" },
      basis: { chain: "verified on-chain", declared: "reported by the client", inferred: "inferred" },
      owner: { client: "on the client side", provider: "on the provider side" },
      rating: { correct: "The operation was carried out correctly", partially: "There are points to address", incorrect: "There was an error in the operation", undetermined: "It cannot be determined yet" },
      recover: { accessible: "Probably accessible", depends: "It depends", none_needed: "Nothing needs to be recovered", unlikely: "Unlikely", none: "Not recoverable", wait: "Wait", unknown: "Undetermined", ok: "In order" },
      confidence: { high: "high", medium: "medium", low: "low" },
    },
    pt: {
      level: { ok: "Em ordem", attention: "Precisa de atenção", problem: "Problema identificado", wait: "Aguardando", unknown: "Indeterminado" },
      status: { ok: "Correto", warning: "Atenção", problem: "Problema", unknown: "Sem dados", info: "Nota" },
      basis: { chain: "verificado na rede", declared: "informado pelo cliente", inferred: "inferido" },
      owner: { client: "do lado do cliente", provider: "do lado do provedor" },
      rating: { correct: "A operação foi realizada corretamente", partially: "Há pontos a corrigir", incorrect: "Houve um erro na operação", undetermined: "Ainda não é possível determinar" },
      recover: { accessible: "Provavelmente acessíveis", depends: "Depende", none_needed: "Não há nada a recuperar", unlikely: "Pouco provável", none: "Não recuperáveis", wait: "Aguardar", unknown: "Indeterminado", ok: "Em ordem" },
      confidence: { high: "alta", medium: "média", low: "baixa" },
    },
  };
  function labels() {
    const locale = typeof K.getLocale === "function" ? K.getLocale() : "es";
    return REPORT_LABELS[locale] || {
      level: LEVEL_LABEL, status: STATUS_LABEL, basis: BASIS_LABEL, owner: OWNER_LABEL,
      rating: RATING_LABEL, recover: RECOVER_LABEL, confidence: CONFIDENCE_LABEL,
    };
  }
  const levelLabel = (l) => labels().level[l] || labels().level.unknown;
  const statusLabel = (s) => labels().status[s] || s;
  const ratingLabel = (r) => labels().rating[r] || labels().rating.undetermined;
  const recoverLabel = (l) => labels().recover[l] || labels().recover.unknown;

  /** @param opts {now?: Date, links?: {label, url}[]} */
  function buildReport(answers, result, opts) {
    const options = opts || {};
    const locale = options.locale || (typeof K.getLocale === "function" ? K.getLocale() : "es");
    const label = REPORT_LABELS[locale] || {
      level: LEVEL_LABEL, status: STATUS_LABEL, basis: BASIS_LABEL, owner: OWNER_LABEL,
      rating: RATING_LABEL, recover: RECOVER_LABEL, confidence: CONFIDENCE_LABEL,
    };
    const copy = locale === "en" ? {
      title: "CRYPTO TRANSACTION EVALUATION · 4kiscan", verdict: "VERDICT", confidence: "Confidence",
      happened: "WHAT HAPPENED", operation: "CLIENT OPERATION", recover: "CAN THE FUNDS BE RECOVERED?",
      alerts: "ALERTS", checks: "CHECKS", data: "TRANSACTION DATA", steps: "NEXT STEPS", limits: "LIMITS OF THIS EVALUATION",
      links: "LINKS", disclaimer: "This report uses public network data and information declared by the client. It is not legal or financial advice.",
    } : locale === "pt" ? {
      title: "AVALIAÇÃO DE OPERAÇÃO CRIPTO · 4kiscan", verdict: "VEREDITO", confidence: "Confiança",
      happened: "O QUE ACONTECEU", operation: "OPERAÇÃO DO CLIENTE", recover: "OS FUNDOS PODEM SER RECUPERADOS?",
      alerts: "ALERTAS", checks: "VERIFICAÇÕES", data: "DADOS DA OPERAÇÃO", steps: "PRÓXIMOS PASSOS", limits: "LIMITES DESTA AVALIAÇÃO",
      links: "LINKS", disclaimer: "Este relatório usa dados públicos da rede e informações declaradas pelo cliente. Não constitui aconselhamento jurídico ou financeiro.",
    } : null;
    const when = (options.now || new Date()).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
    const lines = [];
    const push = (...l) => lines.push(...l);
    const c = copy || {
      title: "EVALUACIÓN DE OPERACIÓN CRIPTO · 4kiscan", verdict: "VEREDICTO", confidence: "Confianza",
      happened: "QUÉ PASÓ", operation: "LA OPERACIÓN DEL CLIENTE", recover: "¿SE PUEDEN RECUPERAR LOS FONDOS?",
      alerts: "ALERTAS", checks: "COMPROBACIONES", data: "DATOS DE LA OPERACIÓN", steps: "PRÓXIMOS PASOS", limits: "LÍMITES DE ESTA EVALUACIÓN",
      links: "ENLACES", disclaimer: "Este informe usa datos públicos de la red y lo declarado por el cliente. No es asesoría legal ni financiera.",
    };
    const generated = locale === "en" ? "Generated" : locale === "pt" ? "Gerado" : "Generado";
    push(c.title, `${generated}: ${when}`, "");
    push(c.verdict, `${label.level[result.verdict.level] || label.level.unknown}: ${result.verdict.headline}`);
    push(`${c.confidence}: ${label.confidence[result.confidence.level] || result.confidence.level}`);
    for (const reason of result.confidence.reasons) push(`  - ${reason}`);
    push("");

    push(c.happened);
    for (const p of result.explanation) push(p);
    push("");

    push(c.operation, `${label.rating[result.clientOperation.rating] || label.rating.undetermined}. ${result.clientOperation.summary || ""}`.trim(), "");
    push(c.recover, `${label.recover[result.recoverability.level] || label.recover.unknown}. ${result.recoverability.text}`, "");

    if (result.alerts.length) {
      push(c.alerts);
      for (const a of result.alerts) push(`- ${a.title}: ${a.detail}`);
      push("");
    }

    push(c.checks);
    for (const c of result.checks) {
      const owner = label.owner[c.owner] && ["problem", "warning"].includes(c.status) ? `; ${label.owner[c.owner]}` : "";
      push(`- [${label.status[c.status] || c.status}] ${c.title} (${label.basis[c.basis] || c.basis}${owner})`, `    ${c.detail}`);
    }
    push("");

    push(c.data);
    for (const f of result.facts) push(`- ${f.label}: ${f.value} (${label.basis[f.basis] || f.basis})`);
    push("");

    push(c.steps);
    result.nextSteps.forEach((s, i) => push(`${i + 1}. ${s}`));
    push("");

    push(c.limits);
    for (const l of result.limits) push(`- ${l}`);
    if (options.links && options.links.length) {
      push("", c.links);
      for (const link of options.links) push(`- ${link.label}: ${link.url}`);
    }
    push("", c.disclaimer);
    return lines.join("\n");
  }

  const TICKET_COPY = {
    es: {
      subject: "Consulta por operación cripto", greeting: "Hola, equipo de soporte:",
      intro: "Necesito ayuda con una operación que no se refleja como esperaba.", summary: "Resumen",
      data: "Datos de la operación", basis: { chain: "verificado en la red", declared: "declarado por mí", inferred: "inferido" },
      request: "Solicitud", ask: "Por favor, revisen el estado de esta operación e indíquenme qué se necesita para resolverla.",
      unknown: "Si falta algún dato, díganme cuál y lo aporto.",
      safety: "No comparto ni compartiré mi frase semilla ni mi clave privada; no las necesito para esta consulta.",
      thanks: "Gracias.", provider: "Proveedor", hash: "Hash de la transacción", links: "Enlaces",
    },
    en: {
      subject: "Crypto transaction inquiry", greeting: "Hello, support team:",
      intro: "I need help with an operation that is not showing up as expected.", summary: "Summary",
      data: "Transaction data", basis: { chain: "verified on-chain", declared: "reported by me", inferred: "inferred" },
      request: "Request", ask: "Please review the status of this operation and tell me what is needed to resolve it.",
      unknown: "If any data is missing, tell me which one and I will provide it.",
      safety: "I am not sharing, and will not share, my seed phrase or private key; they are not needed for this inquiry.",
      thanks: "Thank you.", provider: "Provider", hash: "Transaction hash", links: "Links",
    },
    pt: {
      subject: "Consulta sobre operação cripto", greeting: "Olá, equipe de suporte:",
      intro: "Preciso de ajuda com uma operação que não aparece como esperado.", summary: "Resumo",
      data: "Dados da operação", basis: { chain: "verificado na rede", declared: "informado por mim", inferred: "inferido" },
      request: "Solicitação", ask: "Por favor, revisem o status desta operação e me informem o que é necessário para resolvê-la.",
      unknown: "Se faltar algum dado, informem qual e eu o fornecerei.",
      safety: "Não compartilho nem compartilharei minha frase-semente ou chave privada; elas não são necessárias para esta consulta.",
      thanks: "Obrigado.", provider: "Provedor", hash: "Hash da transação", links: "Links",
    },
  };

  /**
   * Ticket copiable para el soporte de un proveedor. Solo datos de la operación:
   * nunca incluye claves; el texto indica expresamente que no se comparten.
   * @returns {{subject: string, body: string, text: string}}
   */
  function buildSupportTicket(answers, result, opts) {
    const options = opts || {};
    const locale = options.locale || (typeof K.getLocale === "function" ? K.getLocale() : "es");
    const c = TICKET_COPY[locale] || TICKET_COPY.es;
    const provider = typeof K.findProvider === "function" ? K.findProvider((answers || {}).provider) : null;
    const subject = `${c.subject}${provider ? ` · ${provider.label}` : ""} · ${result.verdict.code}`;
    const lines = [c.greeting, c.intro, "", `${c.summary}: ${result.verdict.headline}`, ""];
    lines.push(`${c.data}:`);
    const hash = (answers || {}).tx_hash;
    if (hash) lines.push(`- ${c.hash}: ${hash}`);
    const factLines = (result.facts || []).filter((x) => x.basis !== "inferred").slice(0, 14)
      .map((f) => `- ${f.label}: ${f.value} (${c.basis[f.basis] || f.basis})`);
    if (provider && !factLines.some((line) => line.includes(provider.label))) lines.push(`- ${c.provider}: ${provider.label}`);
    lines.push(...factLines);
    for (const link of options.links || []) lines.push(`- ${link.label}: ${link.url}`);
    lines.push("", `${c.request}: ${c.ask}`, c.unknown, "", c.safety, "", c.thanks);
    const body = lines.join("\n");
    return { subject, body, text: `${subject}\n\n${body}` };
  }

  Object.assign(K, { LEVEL_LABEL, STATUS_LABEL, BASIS_LABEL, OWNER_LABEL, RATING_LABEL, RECOVER_LABEL, levelLabel, statusLabel, ratingLabel, recoverLabel, buildReport, buildSupportTicket });
  if (typeof module !== "undefined" && module.exports) module.exports = K;
})();
