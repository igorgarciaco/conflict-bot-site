// Única coisa que você precisa editar antes de publicar.
// Discord Developer Portal > General Information > Application ID
// (é o mesmo valor de DISCORD_CLIENT_ID no .env do bot; não é segredo).
window.SITE_CONFIG = {
  clientId: '1579641677344153793',
  // View Channels, Send Messages, Embed Links, Add Reactions,
  // Read Message History e Manage Messages (as mesmas do README).
  permissions: '93248',
  // Link do servidor de suporte (opcional). Vazio esconde o botão.
  supportUrl: '',
  // Payment Link da assinatura Premium no Stripe (https://buy.stripe.com/...).
  // O site junta ?client_reference_id=<ID do servidor>, que é como o bot sabe qual servidor pagou.
  // É o mesmo valor de STRIPE_PAYMENT_LINK no .env do bot.
  paymentLink: 'https://buy.stripe.com/eVq5kE1m598n5NQ1Zycwg00',
  // Link de login do portal do cliente do Stripe (https://billing.stripe.com/p/login/...),
  // onde quem assinou cancela ou troca o cartão. Vazio esconde o link no FAQ.
  portalUrl: 'https://billing.stripe.com/p/login/eVq5kE1m598n5NQ1Zycwg00',
  // Endereço da função do painel no Supabase (o mesmo PANEL_API_URL do .env do bot),
  // ex.: https://abcdefghijklmnop.supabase.co/functions/v1/panel. Vazio esconde o link "Painel" no topo.
  // O painel em si fica neste site, em /painel/.
  panelApi: 'https://yuaxvncbvfpxmoqhkahd.supabase.co/functions/v1/panel',
};
