# NexusMap Deploy Plan

Este guia prepara o caminho para lançar com custo controlado, boa performance e rollback simples.

## 1. Plataforma recomendada

- **Frontend/API:** Vercel, por ser Next.js App Router e rotas serverless.
- **Banco/Auth/Storage:** Supabase hosted.
- **Pagamentos:** Stripe em modo live quando checkout estiver revisado.
- **IA:** usar roteamento por perfil: `Rápido`, `Alta qualidade` e modelos experimentais apenas para admin até termos telemetria suficiente.

## 2. Variáveis de ambiente

Configure no ambiente de produção da Vercel:

```bash
NEXT_PUBLIC_APP_URL=https://seu-dominio.com
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
GEMINI_API_KEY=...
OPENAI_API_KEY=...
DEEPGRAM_API_KEY=...
STRIPE_SECRET_KEY=...
STRIPE_WEBHOOK_SECRET=...
```

Regras:

- Nunca expor `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `DEEPGRAM_API_KEY` ou `STRIPE_SECRET_KEY` no cliente.
- `NEXT_PUBLIC_*` somente para valores seguros para browser.
- Definir `NEXT_PUBLIC_APP_URL` sem barra final.

## 3. Supabase antes do deploy

1. Rodar todas as migrations em `supabase/migrations/` no projeto de produção.
2. Conferir RLS nas tabelas principais: `profiles`, `nexus`, `credit_ledger`, `support_requests`, `support_request_comments`.
3. Conferir bucket `avatars`:
   - público para leitura;
   - escrita/update/delete apenas na pasta do próprio `auth.uid()`.
4. Confirmar cascades de delete de conta.
5. Rodar um teste manual com usuário real: criar mapa, salvar, avatar, suporte, créditos.

## 4. Build checklist

Antes de promover produção:

```bash
npm run lint
npx tsc --noEmit
npm run build
```

Observação: hoje há dívidas antigas de lint em componentes do canvas (`CustomNodes.tsx` / `MindMapCanvas.tsx`). Antes do launch público, o ideal é zerar ou registrar esses débitos como exceções temporárias.

## 5. Performance

### Workspace

- A Library já deve carregar paginada e sem `select *` pesado.
- Manter transcrições e summaries fora da listagem inicial.
- Buscar `react_flow_data` completo apenas na tela `/nexus/[id]`.
- Se a base crescer, criar índice adicional em `nexus(user_id, created_at desc)` se ainda não existir.

### Geração de mapas

- Mostrar progresso artificial até ~96% para reduzir ansiedade.
- Evitar retries longos demais no primeiro request.
- Preferir fallback rápido quando o provedor responder `503`.
- Registrar telemetria sempre: modelo, provider, tokens, custo estimado, latência, nós e status.

### Canvas

- Persistir somente payload necessário do React Flow.
- Ignorar estados transitórios no autosave.
- Manter autosave debounced para reduzir writes no Supabase.

## 6. Economia de IA

### Perfis públicos sugeridos

- **Rápido:** modelo barato e com fallback barato.
- **Alta qualidade:** modelo Pro/flagship, cobrando crédito extra.
- **Experimental:** visível apenas para admin enquanto testamos custo/latência/qualidade.

### Estratégia de custo

- Cobrar mais créditos para modelos caros, mas sem exagerar.
- Usar telemetria real antes de precificar modelos OpenAI/Gemini Pro para usuários.
- Limitar tamanho de entrada por fonte:
  - Web/PDF: truncar conteúdo útil antes do prompt.
  - YouTube/transcrição: usar chunks com timestamps, mas sem inflar contexto.
- Para tarefas não críticas, usar modelos nano/mini.
- Para mapas finais de alta qualidade, usar modelo melhor somente quando usuário escolher.

## 7. Observabilidade mínima

Adicionar/acompanhar dashboards no Supabase:

- média de latência por `provider/model/source_type/status`;
- custo estimado por provider/model;
- taxa de `provider_busy`, `sparse`, `invalid_json`, `truncated_response`;
- média de nós por source/model;
- créditos reembolsados por motivo.

## 8. Domínio e auth

1. Configurar domínio na Vercel.
2. Atualizar Supabase Auth URLs:
   - Site URL: `https://seu-dominio.com`
   - Redirect URLs: `https://seu-dominio.com/auth/callback`
3. Configurar OAuth Google/GitHub com callback do Supabase.
4. Testar login, cadastro, reset de senha e expiração de sessão.

## 9. Stripe

1. Criar produtos/preços live.
2. Configurar webhook live para `/api/webhooks/stripe`.
3. Validar assinatura do webhook com `STRIPE_WEBHOOK_SECRET`.
4. Testar compra real pequena.
5. Confirmar crédito no `credit_ledger` e saldo em `profiles`.

## 10. Plano de lançamento

### Fase 0: beta fechado

- Apenas contas conhecidas.
- Modelos experimentais visíveis somente para admin.
- Monitorar custos por 20-50 gerações reais.

### Fase 1: público controlado

- Liberar `Rápido` e `Alta qualidade`.
- Limitar uploads e requests por usuário.
- Suporte e sugestões ativos.

### Fase 2: otimização

- Ajustar preço por crédito usando custo real.
- Avaliar cache/context caching.
- Avaliar fila/background jobs para vídeos/PDFs longos.

## 11. Rollback

- Manter migrations pequenas e reversíveis quando possível.
- Não alterar schema em produção sem migration versionada.
- Em falha de modelo, trocar sequência/fallback em `src/lib/gemini-models.ts` e adapter correspondente.
- Em falha de checkout, desabilitar botão de compra no frontend e manter uso gratuito/creditado até correção.
