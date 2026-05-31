# Design Tecnico - POC de Processamento Assincrono de Acordos Extrajudiciais

## 1. Contexto

A aplicacao atual recebe acordos extrajudiciais via webhook e realiza o processamento com uma LLM de forma sincrona, mantendo a requisicao HTTP aberta ate o fim da analise.

Com o aumento do volume de acordos, esse modelo passa a apresentar problemas como timeout, conexoes encerradas pelo provedor do webhook e baixa capacidade de escalar o processamento.

Esta POC propoe uma arquitetura assincrona para desacoplar o recebimento do webhook do processamento realizado pela LLM.

---

## 2. Objetivo

Construir uma Prova de Conceito em Node.js com TypeScript e Express que demonstre o seguinte fluxo:

```text
Receber webhook de forma sincrona
Autenticar a origem da requisicao
Validar payload
Aplicar idempotencia basica
Enfileirar mensagem
Retornar HTTP 202 imediatamente
Processar acordo de forma assincrona
Simular chamada para LLM
Simular envio outbound para API WhatsApp
Registrar logs seguros sem exposicao de PII
```

---

## 3. Escopo da POC

### Incluido

* API HTTP com Express
* TypeScript
* Endpoint `POST /webhook/acordos`
* Endpoint `GET /health`
* Validacao de payload com Zod
* Fila em memoria
* Producer/Consumer
* Processamento assincrono
* Simulacao de LLM
* Simulacao de envio outbound WhatsApp
* Retry com limite de 3 tentativas
* Dead Letter Queue em memoria
* Logs estruturados
* Protecao contra exposicao de PII em logs
* Testes automatizados
* Contrato de broker abstrato para facilitar migracao futura
* Idempotencia basica de entrada e saida
* Classificacao de falhas transitorias e permanentes
* Backoff simples para retries
* Autenticacao basica de webhook configuravel

### Fora do escopo

* Banco de dados
* RabbitMQ real
* Redis real
* Integracao real com LLM
* Integracao real com WhatsApp
* Deploy em ambiente cloud
* Persistencia duravel de mensagens

---

## 4. Principios Nao Funcionais

Esta POC deve validar nao apenas o desacoplamento assincrono, mas tambem contratos operacionais minimos que reduzam retrabalho na futura migracao para um broker real.

### Principios

* idempotencia no recebimento do webhook
* idempotencia antes do envio outbound
* retries apenas para falhas transitorias
* uso de DLQ para falhas permanentes ou tentativas esgotadas
* logs e erros sanitizados sem PII
* capacidade de observar fila, retries e DLQ
* desenho broker-agnostic para facilitar troca da fila em memoria por RabbitMQ

---

## 5. Arquitetura da POC

```mermaid
flowchart TD
    A[Webhook Provider] --> B[API Express]
    B --> C[Autenticacao Basica do Webhook]
    C --> D[Validacao com Zod]
    D --> E[Idempotencia de Entrada]
    E --> F[Fila em Memoria via Contrato de Broker]
    F --> G[HTTP 202 Accepted]
    F --> H[Consumer Assincrono]
    H --> I[LLM Mock]
    I --> J[Outbound WhatsApp Mock]
    J --> K[Logs Seguros e Metricas]

    H -->|Falha transitoria| L[Retry com Backoff]
    L -->|Ate 3 tentativas| H
    H -->|Falha permanente| M[Dead Letter Queue]
    L -->|Excedeu tentativas| M
```

---

## 6. Fluxo Principal

1. Um webhook envia um acordo extrajudicial para `POST /webhook/acordos`.
2. A API valida a autenticidade da requisicao por mecanismo simples e configuravel, como token compartilhado ou assinatura HMAC mockavel.
3. A API valida o payload usando Zod.
4. Se o payload for invalido, a API retorna `400 Bad Request`.
5. Se a autenticacao falhar, a API retorna `401 Unauthorized` ou `403 Forbidden`.
6. Se o payload for valido, a API gera um `correlationId` e um `messageId`.
7. A API verifica se a mensagem ou o `agreementId` ja foi aceito anteriormente dentro da janela de idempotencia da POC.
8. A mensagem e publicada em uma fila em memoria por meio de um contrato abstrato de broker.
9. A API retorna `202 Accepted` imediatamente.
10. Um consumer reserva o job para processamento assincrono.
11. O consumer incrementa `attempts` no inicio de cada tentativa real de processamento.
12. O consumer chama o servico mockado de LLM.
13. Apos a resposta da LLM, o consumer chama o servico mockado de envio outbound WhatsApp.
14. Antes do envio outbound, o consumer aplica idempotencia para evitar envio duplicado.
15. Em caso de sucesso, o job e marcado como concluido.
16. Em caso de falha transitoria, o job e reagendado com backoff.
17. Em caso de falha permanente ou esgotamento de tentativas, o job e movido para a DLQ.
18. O resultado final e registrado em log sem expor dados sensiveis.

---

## 7. Contrato do Webhook

### Endpoint

```http
POST /webhook/acordos
```

### Payload esperado

```json
{
  "agreementId": "agr_123",
  "customer": {
    "name": "Joao da Silva",
    "document": "12345678900",
    "phone": "+5535999999999"
  },
  "case": {
    "type": "extrajudicial_agreement",
    "description": "Cliente deseja renegociar divida.",
    "amount": 2500.75,
    "currency": "BRL"
  }
}
```

### Resposta de sucesso

```http
202 Accepted
```

```json
{
  "status": "accepted",
  "correlationId": "abc123",
  "messageId": "msg_123",
  "message": "Acordo recebido e enviado para processamento assincrono"
}
```

### Resposta de erro de validacao

```http
400 Bad Request
```

```json
{
  "status": "error",
  "message": "Payload invalido",
  "errors": [
    {
      "field": "case.amount",
      "message": "O valor deve ser maior que zero"
    }
  ]
}
```

---

## 8. Seguranca do Webhook

Mesmo sendo uma POC, o endpoint de entrada nao deve aceitar requisicoes arbitrarias sem uma camada basica de protecao.

### Requisitos minimos

* aceitar autenticacao por token compartilhado configuravel ou assinatura HMAC mockavel
* rejeitar requisicoes sem credencial valida
* limitar o tamanho do payload recebido
* prever rate limiting simples ou, no minimo, documentar esse requisito para evolucao

### Objetivo

Reduzir risco de abuso do endpoint, injecao de carga artificial e poluicao da fila ou DLQ.

---

## 9. Validacao do Payload

A validacao deve ser feita com Zod.

### Regras

* `agreementId`: obrigatorio, string nao vazia
* `customer.name`: obrigatorio, string nao vazia
* `customer.document`: obrigatorio, string nao vazia
* `customer.phone`: obrigatorio, string nao vazia
* `case.type`: obrigatorio, deve aceitar inicialmente `extrajudicial_agreement`
* `case.description`: obrigatorio, string nao vazia
* `case.amount`: obrigatorio, numero maior que zero
* `case.currency`: obrigatorio, enum com valor inicial `BRL`

### Observacao

Mesmo que dados pessoais sejam recebidos no payload, eles nao devem ser registrados em logs.

---

## 10. Envelope da Mensagem e Modelo Interno do Job

A mensagem enfileirada deve usar um envelope interno estavel, preparado para migracao futura para um broker real.

```ts
type AgreementMessage = {
  messageId: string;
  correlationId: string;
  agreementId: string;
  payload: AgreementWebhookPayload;
  attempts: number;
  maxAttempts: number;
  payloadVersion: string;
  createdAt: string;
  headers?: Record<string, string>;
};
```

### Campos

* `messageId`: identificador unico da mensagem
* `correlationId`: identificador usado para rastrear o fluxo completo
* `agreementId`: identificador funcional do acordo
* `payload`: payload original recebido pelo webhook
* `attempts`: quantidade de tentativas ja realizadas
* `maxAttempts`: limite maximo de tentativas
* `payloadVersion`: versao do contrato da mensagem
* `createdAt`: data de criacao do job
* `headers`: metadados livres compativeis com um futuro broker

### Observacoes

* `agreementId` e `messageId` nao se substituem
* `messageId` identifica a entrega tecnica
* `agreementId` ajuda a implementar idempotencia funcional
* o payload pode conter PII, mas nao deve ser logado

---

## 11. Contrato Abstrato de Broker

A fila em memoria da POC deve respeitar um contrato conceitual compativel com uma futura implementacao RabbitMQ.

### Operacoes conceituais

* `enqueue(message)`
* `reserve()`
* `ack(messageId)`
* `retry(message, delayMs, reason)`
* `deadLetter(message, reason)`
* `stats()`

### Objetivo

Evitar acoplamento da regra de negocio a implementacao especifica da fila em memoria.

---

## 12. Semantica do Consumer

### Estado do job

* `pending`
* `processing`
* `retry_scheduled`
* `succeeded`
* `dead_lettered`

### Regras

* a POC pode iniciar com um unico consumer serial para simplificar concorrencia
* o contrato deve permitir evolucao para multiplos consumers
* um job so pode estar em `processing` em um unico consumer por vez
* `attempts` deve ser incrementado no inicio de cada processamento real
* o consumer so deve marcar sucesso apos concluir LLM e outbound
* em falha transitoria, o job sai de `processing` para `retry_scheduled`
* em falha permanente, o job vai diretamente para `dead_lettered`
* o mesmo job nao deve ser processado duas vezes em paralelo

### Concorrencia

Mesmo em Node.js, operacoes assincronas podem criar condicoes de corrida se houver mais de um loop consumidor ou reserva incorreta de itens em processamento. A documentacao deve considerar isso desde a POC.

---

## 13. Idempotencia

O sistema deve reduzir o risco de processamento e envio duplicados.

### Idempotencia de entrada

* o recebimento do webhook deve verificar duplicidade por `messageId` externo quando existir ou por `agreementId`
* mensagens duplicadas podem retornar `202 Accepted`, desde que nao sejam processadas novamente

### Idempotencia de saida

* antes do envio outbound, o sistema deve verificar se aquele acordo ja gerou o mesmo efeito observavel
* o objetivo e evitar o envio duplicado de mensagem ao cliente em cenarios de retry ou duplicidade de webhook

---

## 14. Retry

O sistema deve tentar reprocessar mensagens que falharem durante o processamento assincrono.

### Regra

* maximo de 3 tentativas
* a primeira execucao conta como tentativa
* apenas falhas transitorias devem gerar retry
* falhas permanentes nao devem ser reenfileiradas
* em caso de falha transitoria, o job deve ser reagendado com backoff
* ao exceder o limite, o job deve ser movido para a DLQ

### Classificacao de falhas

Exemplos de falhas transitorias:

* indisponibilidade temporaria da LLM
* timeout no servico outbound
* erro temporario de rede

Exemplos de falhas permanentes:

* payload semanticamente invalido apos validacao
* regra de negocio que impede processamento
* resposta invalida nao recuperavel do servico mockado

### Estrategia de backoff

* usar backoff exponencial simples
* adicionar jitter para evitar retries sincronizados
* registrar o motivo da falha e a categoria do erro

### Fluxo

```mermaid
flowchart TD
    A[Consumer processa job] --> B{Sucesso?}
    B -->|Sim| C[Finaliza processamento]
    B -->|Nao| D{Falha transitoria?}
    D -->|Nao| G[Move para DLQ]
    D -->|Sim| E{Attempts menor que 3?}
    E -->|Sim| F[Agenda retry com backoff]
    E -->|Nao| G[Move para DLQ]
```

---

## 15. Dead Letter Queue

A Dead Letter Queue deve ser uma estrutura em memoria usada para armazenar jobs que falharam apos o limite de tentativas ou por falha permanente.

### Formato conceitual

```ts
type DeadLetterJob = {
  messageId: string;
  correlationId: string;
  agreementId: string;
  attempts: number;
  firstFailedAt: string;
  lastFailedAt: string;
  reason: string;
  errorCategory: "transient_exhausted" | "permanent";
  lastErrorMessage: string;
  originalPayload: AgreementWebhookPayload;
};
```

### Observacoes

* o `originalPayload` pode existir na estrutura em memoria da POC
* o `originalPayload` nao deve ser impresso em logs
* logs relacionados a DLQ devem usar apenas dados nao sensiveis
* a DLQ deve funcionar como quarentena operacional, nao como descarte silencioso
* nao deve existir replay automatico da DLQ
* deve existir previsao de replay manual controlado em futura evolucao
* o motivo da falha deve ser padronizado

### Exemplo de log permitido

```json
{
  "event": "agreement.moved_to_dlq",
  "agreementId": "agr_123",
  "correlationId": "abc123",
  "attempts": 3,
  "reason": "LLM_PROCESSING_FAILED"
}
```

---

## 16. Health Check

### Endpoint

```http
GET /health
```

### Resposta sem problemas

```json
{
  "status": "ok",
  "queue": {
    "pending": 0,
    "processing": 0,
    "retryScheduled": 0,
    "deadLetter": 0,
    "oldestPendingAgeMs": 0
  },
  "alerts": []
}
```

### Resposta com DLQ

```json
{
  "status": "degraded",
  "queue": {
    "pending": 0,
    "processing": 0,
    "retryScheduled": 1,
    "deadLetter": 2,
    "oldestPendingAgeMs": 15000
  },
  "alerts": [
    {
      "type": "DLQ_NOT_EMPTY",
      "message": "Existem mensagens na Dead Letter Queue. O time tecnico deve ser notificado."
    }
  ]
}
```

Na POC, quando houver mensagens na DLQ, a aplicacao pode gerar um log simulando o alerta ao tech lead.

Exemplo:

```text
[ALERT] DLQ possui mensagens. Simulando notificacao para techlead@empresa.com
```

Em producao, esse alerta deve ser tratado por ferramentas de observabilidade, como CloudWatch, Prometheus, Slack ou e-mail.

---

## 17. Observabilidade

Alem de logs estruturados, a aplicacao deve prever sinais operacionais minimos para troubleshooting.

### Observacao especifica da POC

Para facilitar avaliacao manual, os logs estruturados podem ser armazenados em memoria e tambem impressos no terminal durante a execucao local.

Esse comportamento e intencionalmente restrito a POC. Em producao, logs e eventos operacionais devem ser encaminhados para a plataforma de observabilidade adotada, e nao depender de console como destino primario.

### Metricas desejadas

* quantidade de mensagens recebidas
* quantidade de mensagens aceitas
* quantidade de mensagens processadas com sucesso
* quantidade de retries agendados
* quantidade de mensagens na DLQ
* tempo em fila
* tempo de processamento total
* tempo de resposta da LLM
* tempo de resposta do outbound

### Eventos estruturados minimos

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

## 18. Simulacao de LLM

O servico de LLM deve ser mockado.

### Responsabilidade

Receber um acordo e retornar uma sugestao simulada de resolucao.

### Comportamento esperado

* simular latencia usando delay artificial
* retornar uma resposta deterministica ou parcialmente mockada
* permitir simular falhas para testes de retry e DLQ

### Exemplo de resposta

```json
{
  "resolution": "Proposta de renegociacao gerada com sucesso.",
  "recommendedAction": "SEND_WHATSAPP_MESSAGE"
}
```

---

## 19. Simulacao de Outbound WhatsApp

O servico outbound deve simular o envio da resposta para uma API de mensageria WhatsApp.

### Responsabilidade

Receber o resultado da LLM e simular o envio da mensagem ao usuario.

### Observacao

O envio outbound deve respeitar a estrategia de idempotencia para evitar mensagens duplicadas em cenarios de retry.

### Exemplo de log permitido

```json
{
  "event": "outbound.message.sent",
  "agreementId": "agr_123",
  "correlationId": "abc123",
  "channel": "whatsapp",
  "status": "success"
}
```

---

## 20. Politica de Logs e PII

A aplicacao deve usar logs estruturados.

### Dados permitidos em log

* `agreementId`
* `correlationId`
* `messageId`
* `status`
* `event`
* `attempts`
* `errorCode`
* timestamps

### Dados proibidos em log

* nome do cliente
* CPF ou documento
* telefone
* descricao completa do acordo
* payload completo

### Motivo

O dominio envolve dados sensiveis e deve evitar exposicao desnecessaria de PII, seguindo boas praticas relacionadas a LGPD.

### Regras adicionais

* a sanitizacao de logs deve ser centralizada
* erros nao devem serializar automaticamente payloads completos
* stack traces devem ser avaliadas antes de serem logadas para evitar inclusao indireta de PII
* mascaramento nao substitui exclusao quando o dado nao for necessario operacionalmente

---

## 21. Estrutura de Pastas Sugerida

```text
src/
  app.ts
  server.ts

  routes/
    webhook.routes.ts
    health.routes.ts

  controllers/
    webhook.controller.ts
    health.controller.ts

  validators/
    agreementPayload.schema.ts

  queues/
    inMemoryQueue.ts
    agreement.consumer.ts
    agreementJob.types.ts
    broker.interface.ts

  services/
    llm.service.ts
    outboundWhatsapp.service.ts
    idempotency.service.ts
    webhookAuth.service.ts

  utils/
    logger.ts
    correlationId.ts
    sleep.ts
    backoff.ts
    sanitizeError.ts

  errors/
    AppError.ts

tests/
  webhook.test.ts
  health.test.ts
  queue.test.ts
  consumer.test.ts
  pii-logging.test.ts
  idempotency.test.ts
  retry.test.ts
  dlq.test.ts
  webhook-auth.test.ts

docs/
  technical-design.md
  adr/
    001-in-memory-qeue-poc.md
    002-production-message-broker.md
    003-loggin-and-pii-protection.md
```

---

## 22. Testes Automatizados

A POC deve conter testes automatizados cobrindo os principais fluxos.

### Testes obrigatorios

#### Webhook

* deve retornar `202 Accepted` para payload valido
* deve retornar `400 Bad Request` para payload invalido
* deve enfileirar mensagem valida
* nao deve enfileirar mensagem invalida

#### Validacao

* deve rejeitar `agreementId` vazio
* deve rejeitar `amount` menor ou igual a zero
* deve rejeitar `currency` diferente de `BRL`
* deve rejeitar campos obrigatorios ausentes

#### Consumer

* deve consumir job da fila
* deve chamar servico de LLM
* deve chamar servico outbound apos sucesso da LLM
* deve registrar conclusao sem PII

#### Retry

* deve tentar novamente quando o processamento falhar
* deve aplicar retry apenas para falhas transitorias
* nao deve aplicar retry para falhas permanentes
* deve mover para DLQ apos 3 tentativas

#### Idempotencia

* deve evitar processamento duplicado do mesmo acordo
* deve evitar envio outbound duplicado

#### Concorrencia

* nao deve processar o mesmo job duas vezes em paralelo
* deve refletir corretamente jobs em `processing` e `retry_scheduled`

#### Health

* deve retornar `ok` quando nao houver DLQ
* deve retornar `degraded` quando houver mensagens na DLQ
* deve expor contadores de retry agendado e idade da fila

#### Seguranca

* deve rejeitar webhook sem autenticacao valida
* deve respeitar limite de tamanho de payload

#### PII

* logs nao devem conter nome
* logs nao devem conter documento
* logs nao devem conter telefone
* logs nao devem conter payload completo
* logs de erro nao devem conter payload completo

#### Resiliencia

* deve suportar graceful shutdown sem perder consistencia interna de estado
* deve se comportar adequadamente quando a fila atingir a capacidade maxima da POC

---

## 23. Criterios de Aceite

A POC sera considerada concluida quando:

* o webhook responder imediatamente com `202 Accepted`
* o processamento ocorrer de forma assincrona
* a LLM for simulada
* o envio outbound for simulado
* houver retry com limite de 3 tentativas
* retries forem aplicados apenas para falhas transitorias
* houver DLQ em memoria
* o health check reportar estado da fila
* houver protecao basica do webhook
* houver idempotencia basica de entrada e saida
* logs nao expuserem PII
* os testes automatizados cobrirem os principais fluxos
* a documentacao explicar a evolucao para producao

---

## 24. Evolucao para Producao

A fila em memoria e adequada apenas para a POC.

Para producao, a recomendacao principal e usar RabbitMQ.

### RabbitMQ

Indicado para uma solucao mais robusta e escalavel.

Vantagens:

* broker maduro
* suporte a exchanges
* roteamento avancado
* multiplas filas
* multiplos consumers
* suporte a DLQ
* maior controle operacional
* semantica nativa de `ack`, `nack` e dead-letter exchange

### BullMQ + Redis

Alternativa valida caso a prioridade seja entregar rapidamente uma solucao produtiva em Node.js.

Vantagens:

* integracao simples com Node.js
* retries nativos
* delayed jobs
* dashboard com Bull Board
* menor complexidade inicial

### Decisao sugerida

* POC: fila em memoria
* Producao robusta: RabbitMQ
* Producao rapida ou simplificada: BullMQ + Redis

### Compatibilidade conceitual desejada com RabbitMQ

* `AgreementMessage.messageId` deve mapear para identificador da mensagem
* `correlationId` deve ser preservado como metadado de rastreabilidade
* `headers` devem permitir metadados transportaveis
* `enqueue`, `reserve`, `ack`, `retry` e `deadLetter` devem espelhar conceitos de broker real
* retry deve poder evoluir para padroes com fila de atraso ou TTL mais dead-letter exchange
* DLQ deve poder evoluir para exchange e fila dedicadas
* o desenho nao deve acoplar a regra de negocio a implementacao da fila em memoria

---

## 25. Consideracoes Finais

Esta POC nao busca demonstrar a melhor integracao possivel com uma LLM ou WhatsApp, mas sim validar a mudanca arquitetural necessaria para remover o processamento demorado da requisicao HTTP original.

O principal ganho esperado e transformar um fluxo sincrono sujeito a timeout em um fluxo assincrono, rastreavel, testavel e preparado para evolucao futura, sem perder de vista preocupacoes fundamentais como idempotencia, concorrencia, seguranca, retry e observabilidade.
