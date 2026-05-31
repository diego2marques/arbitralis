# ADR-0003 - Observabilidade e Protecao de Dados Sensiveis

## Contexto

A aplicacao processa informacoes potencialmente sensiveis relacionadas a clientes e acordos extrajudiciais.

E necessario evitar exposicao indevida de dados e garantir rastreabilidade operacional.

---

## Decisao

Adotar logs estruturados utilizando `correlationId` e `messageId`.

Proibir o registro de informacoes pessoais identificaveis em logs, erros e eventos operacionais.

Complementar logs com sinais minimos de observabilidade, incluindo health check e metricas operacionais basicas.

---

## Dados Permitidos

* agreementId
* correlationId
* messageId
* status
* event
* attempts
* errorCode
* timestamps

---

## Dados Proibidos

* nome
* CPF
* telefone
* payload completo
* descricao do acordo

---

## Eventos Estruturados Minimos

* `webhook.received`
* `job.enqueued`
* `job.processing_started`
* `job.processing_succeeded`
* `job.retry_scheduled`
* `job.dead_lettered`
* `outbound.sent`
* `outbound.failed`

### Campos recomendados por evento

* `event`
* `timestamp`
* `correlationId`
* `messageId`
* `agreementId`
* `attempts`
* `status`
* `errorCode` quando aplicavel

---

## Regras de Sanitizacao

* a sanitizacao deve ser centralizada
* erros nao devem serializar payload completo por padrao
* stack traces devem ser avaliadas antes do log para evitar inclusao indireta de PII
* mascaramento nao substitui exclusao quando o dado nao for necessario operacionalmente

---

## Monitoramento

O endpoint de health check devera expor:

* quantidade de mensagens pendentes
* quantidade de mensagens em processamento
* quantidade de mensagens com retry agendado
* quantidade de mensagens na DLQ
* idade da mensagem pendente mais antiga

Tambem e desejavel medir:

* quantidade de mensagens recebidas
* quantidade de mensagens processadas com sucesso
* taxa de retry
* taxa de DLQ
* latencia de fila
* latencia de LLM
* latencia de outbound

---

## Alertas

Na POC:

* alerta simulado via log

Em producao:

* Slack
* E-mail
* Datadog
* CloudWatch
* PagerDuty

Estados esperados:

* `ok` quando nao houver DLQ nem sinais de saturacao
* `degraded` quando houver DLQ ou retry acumulado
* `unhealthy` quando houver saturacao severa ou indisponibilidade critica

---

## Beneficios

* conformidade com boas praticas de LGPD
* facilidade de troubleshooting
* rastreabilidade completa do fluxo
* base mais preparada para operacao futura em broker real
