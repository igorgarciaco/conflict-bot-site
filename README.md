# Site do Conflict Bot

Página estática (HTML, CSS e JS puros, sem build e sem dependências) para as pessoas conhecerem o bot e convidarem para o servidor delas. Não importa nada do código do bot, então pode morar num repositório separado e público.

## Antes de publicar

Abra `config.js` e troque `COLE_AQUI_O_APPLICATION_ID` pelo **Application ID** do bot (Discord Developer Portal > General Information). É o mesmo valor de `DISCORD_CLIENT_ID` no `.env` do bot e não é segredo. Nunca coloque o token aqui.

Enquanto o ID não estiver lá, os botões de convite mostram um aviso em vez de abrir o Discord.

O link gerado é:

```
https://discord.com/oauth2/authorize?client_id=SEU_ID&permissions=93248&scope=bot+applications.commands
```

`93248` = Ver canais, Enviar mensagens, Inserir links, Adicionar reações, Ler histórico e Gerenciar mensagens (as mesmas permissões do README do bot). `supportUrl` em `config.js` é opcional: com um convite do servidor de suporte, aparece um link no rodapé.

### Assinatura do Premium

O card do Premium tem um campo para o **ID do servidor** e o botão **Assinar Premium**. Ele abre o `paymentLink` de `config.js` (o Payment Link do Stripe, o mesmo `STRIPE_PAYMENT_LINK` do bot) com `?client_reference_id=<ID do servidor>`. O bot lê esse ID no pagamento concluído e liga o Premium daquele servidor sozinho. O campo aceita o ID ou o link de qualquer canal do servidor. Quem chega pelo link de um streamer (`?ref=CODIGO`) fica com o código guardado no navegador por 30 dias, e o pagamento leva `<ID do servidor>_CODIGO`, que o bot usa para pagar a comissão do streamer (os códigos são criados no bot com `/premium streamer-add`). Ao sair do modo de teste do Stripe, troque o `paymentLink` pelo link de produção. `portalUrl` (opcional) mostra no FAQ o link para cancelar.

## Ver localmente

Basta abrir `index.html` no navegador.

## Publicar no GitHub Pages (grátis)

1. Crie um repositório **público** novo no GitHub, por exemplo `conflict-bot-site` (o Pages grátis exige repositório público; o código do bot continua privado no repositório dele).
2. Envie os arquivos desta pasta para a raiz do repositório novo:
   ```bash
   cd site
   git init -b main
   git add .
   git commit -m "Site do Conflict Bot"
   git remote add origin https://github.com/SEU_USUARIO/conflict-bot-site.git
   git push -u origin main
   ```
3. No GitHub: **Settings > Pages > Build and deployment > Source: Deploy from a branch**, branch `main`, pasta `/ (root)`, **Save**.
4. Em um ou dois minutos o site fica em `https://SEU_USUARIO.github.io/conflict-bot-site/`.

Alternativa: na Vercel ou na Netlify, importe o repositório e publique sem configurar nada (não há comando de build).

## Planos

A seção Free vs Premium é só vitrine: não há pagamento. Os valores entre colchetes (`[X]`, `R$ [preço]`) são marcadores para você trocar quando decidir os limites e o preço, e a divisão de recursos é uma proposta.
