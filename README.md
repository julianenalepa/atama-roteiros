# Atama · Roteiros

Painel interno da Atama para planejar roteiros de gravação externa, com links públicos somente leitura para os profissionais que vão gravar.

## Estrutura

```
Cliente ──< Planejamento ──< Roteiro (vídeo)
```

- **Clientes**: nome, logotipo, cor, contatos e observações. Excluir um cliente remove os planejamentos e roteiros dele (há confirmação antes).
- **Planejamentos**: sempre ligados a um cliente (ex.: "Janeiro 2027"), com período. Podem ser **arquivados** para ficar no histórico.
- **Roteiros**: nome, roteiro com formatação (cenas, falas, negrito, itálico, listas, marca-texto), link de referência, data de publicação, data limite de envio, instruções adicionais e status:
  🟡 Aguardando envio do material · 🔵 Em edição · 🟢 Finalizado.

## Links públicos (sem login, somente leitura)

| Link | Endereço | Conteúdo |
|---|---|---|
| Roteiro | `/r/<token>` | Roteiro completo |
| Planejamento | `/p/<token>` | Todos os roteiros do planejamento |
| Cliente | `/c/<token>` | Roteiros dos planejamentos ativos do cliente |
| Geral | `/g/<token>` | Roteiros de todos os clientes (planejamentos ativos) |

- Os tokens são aleatórios (144 bits) e não sequenciais.
- Cada link pode ser **desativado** ou **regenerado** pela tela "Compartilhar". O link antigo para de funcionar na hora.
- Roteiros excluídos e links desativados respondem "Link indisponível" (404).
- As páginas públicas não têm botões administrativos. Toda a API exige login.
- Os textos formatados passam por um filtro no servidor (lista de tags permitidas), então ninguém consegue injetar scripts.

## Executar

Requisito: **Node.js 22.13 ou superior**. O projeto não tem dependências externas: usa o SQLite embutido no Node.

```bash
ADMIN_PASSWORD="uma-senha-forte" npm start
```

Acesse http://localhost:3000 e entre com a senha.

| Variável | Padrão | Descrição |
|---|---|---|
| `ADMIN_PASSWORD` | `atama2027` | Senha do painel interno. **Defina sempre em produção.** |
| `PORT` | `3000` | Porta HTTP |
| `DATA_DIR` | `./data` | Pasta do banco `atama.db`. Precisa ser um disco persistente. |

## Publicar na internet

Os links só funcionam para pessoas de fora quando o sistema está num servidor público com HTTPS. Opções simples:

- **VPS** (Hostinger, DigitalOcean etc.): `npm start` com PM2 ou systemd, atrás de Nginx/Caddy com HTTPS.
- **Railway / Render / Fly.io**: use o `Dockerfile` e monte um **volume persistente** em `/data`. Sem volume, os dados se perdem a cada deploy.

```bash
docker build -t atama-roteiros .
docker run -d -p 3000:3000 -e ADMIN_PASSWORD="uma-senha-forte" -v atama-data:/data atama-roteiros
```

**Backup:** copie o arquivo `DATA_DIR/atama.db` (junto com `atama.db-wal`, se existir).
