# POC - Processamento Assincrono de Acordos Extrajudiciais

## Objetivo

Esta Prova de Conceito demonstra uma abordagem para desacoplar o recebimento de acordos extrajudiciais do processamento realizado por uma LLM.

O objetivo e eliminar timeouts causados por processamento sincrono e validar uma arquitetura assincrona baseada no padrao Producer/Consumer.

---

## Problema

Fluxo atual:

```mermaid
flowchart LR
    A[Webhook] --> B[API]
    B --> C[LLM]
    C --> D[Resposta HTTP]
```

O processamento ocorre dentro da mesma requisicao HTTP, aumentando o risco de timeout conforme o volume cresce.

---

## Solucao

Fluxo proposto:

```mermaid
flowchart TD
    A[Webhook]
    B[API Express]
    C[Autenticacao Basica]
    D[Validacao]
    E[Idempotencia]
    F[Fila em Memoria]
    G[Consumer]
    H[LLM Mock]
    I[Outbound WhatsApp Mock]

    A --> B
    B --> C
    C --> D
    D --> E
    E --> F
    F --> G
    G --> H
    H --> I
```

A API retorna imediatamente apos enfileirar a mensagem.

---

## Principais Caracteristicas

* Node.js
* TypeScript
* Express
* Processamento assincrono
* Producer / Consumer
* Retry com classificacao de falhas
* Dead Letter Queue
* Correlation ID e Message ID
* Idempotencia basica
* Logs sem exposicao de PII
* Testes automatizados
* Contrato de broker preparado para migracao futura

---

## Principios Arquiteturais

* idempotencia de entrada e de saida
* retry apenas para falhas transitorias
* DLQ para falhas permanentes ou tentativas esgotadas
* logs estruturados e sanitizados sem PII
* desenho broker-agnostic para futura migracao de fila

---

## Limitacoes Conhecidas da POC

* fila em memoria sem persistencia duravel
* sem escalabilidade horizontal
* autenticacao do webhook propositalmente basica
* integracoes externas ainda mockadas
* logs estruturados sao armazenados em memoria e tambem impressos no terminal para facilitar avaliacao manual da POC

Observacao:
essa impressao em terminal existe apenas para demonstracao e teste manual da POC. Em producao, a saida operacional deve ser direcionada para a stack de observabilidade definida pelo ambiente, sem depender de console como mecanismo principal.

---

## Documentacao

| Documento | Objetivo |
| --- | --- |
| `docs/technical-design.md` | Design tecnico completo |
| `docs/adr/001-in-memory-qeue-poc.md` | Uso de fila em memoria na POC |
| `docs/adr/002-production-message-broker.md` | Broker de producao e criterios de migracao |
| `docs/adr/003-loggin-and-pii-protection.md` | Observabilidade e protecao de PII |

---

## Payload de Exemplo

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

---

## Execucao

```bash
npm install
npm run dev
```

---

## Testes

```bash
npm run test
```

---

## Testes Manuais no Postman

Para testar manualmente, rode antes a aplicacao:

```bash
npm run dev
```

Por padrao, a API sobe em `http://localhost:3000` e usa o token `dev-token`.

### 1. Caminho feliz

**Method**

`POST`

**URL**

`http://localhost:3000/webhook/acordos`

**Headers**

* `Content-Type: application/json`
* `x-webhook-token: dev-token`

**Body**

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

**Resposta esperada**

* status HTTP `202 Accepted`
* body com `status`, `correlationId`, `messageId` e mensagem de aceite

**Logs esperados no terminal**

* `webhook.received`
* `job.enqueued`
* `job.processing_started`
* `outbound.sent`
* `job.processing_succeeded`

**Conferencia opcional**

Fazer um `GET` em `http://localhost:3000/health`.

Esperado:

* `status: "ok"`
* `pending: 0`
* `processing: 0`
* `retryScheduled: 0`
* `deadLetter: 0`

### 2. Caminho de retry

Esse fluxo simula falha transitoria da LLM.

**Method**

`POST`

**URL**

`http://localhost:3000/webhook/acordos`

**Headers**

* `Content-Type: application/json`
* `x-webhook-token: dev-token`

**Body**

```json
{
  "agreementId": "llm-transient-fail-manual-1",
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

**Resposta esperada**

* status HTTP `202 Accepted`

**Logs esperados no terminal**

* `webhook.received`
* `job.enqueued`
* `job.processing_started` com `attempts: 1`
* `outbound.failed` com `reason: "TRANSIENT_LLM_ERROR"`
* `job.retry_scheduled` com `attempts: 1`
* `job.processing_started` com `attempts: 2`
* `outbound.failed` com `reason: "TRANSIENT_LLM_ERROR"`
* `job.retry_scheduled` com `attempts: 2`
* `job.processing_started` com `attempts: 3`
* `outbound.failed` com `reason: "TRANSIENT_LLM_ERROR"`
* `job.dead_lettered`

**Conferencia opcional**

Fazer um `GET` em `http://localhost:3000/health`.

Esperado:

* `status: "degraded"`
* `deadLetter: 1`

### 3. Caminho unauthorized

Esse fluxo valida a protecao basica do webhook.

**Method**

`POST`

**URL**

`http://localhost:3000/webhook/acordos`

**Headers**

* `Content-Type: application/json`

Nao enviar o header `x-webhook-token`, ou enviar valor incorreto.

**Body**

```json
{
  "agreementId": "agr_unauthorized",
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

**Resposta esperada**

* status HTTP `401 Unauthorized`
* body com `status: "error"`

**Comportamento esperado**

* a mensagem nao deve ser enfileirada
* nao deve haver processamento assincrono

### 4. Caminho bad request

Esse fluxo valida rejeicao de payload invalido.

**Method**

`POST`

**URL**

`http://localhost:3000/webhook/acordos`

**Headers**

* `Content-Type: application/json`
* `x-webhook-token: dev-token`

**Body**

```json
{
  "agreementId": "",
  "customer": {
    "name": "Joao da Silva",
    "document": "12345678900",
    "phone": "+5535999999999"
  },
  "case": {
    "type": "extrajudicial_agreement",
    "description": "Cliente deseja renegociar divida.",
    "amount": 0,
    "currency": "BRL"
  }
}
```

**Resposta esperada**

* status HTTP `400 Bad Request`
* body com `status: "error"`
* lista de erros de validacao

**Comportamento esperado**

* a mensagem nao deve ser enfileirada
* nao deve haver processamento assincrono

### 5. Caminho de falha permanente com DLQ

Esse fluxo simula uma falha nao transitoria. Nesse caso, o job nao deve passar por retry e deve ir diretamente para a Dead Letter Queue.

**Method**

`POST`

**URL**

`http://localhost:3000/webhook/acordos`

**Headers**

* `Content-Type: application/json`
* `x-webhook-token: dev-token`

**Body**

```json
{
  "agreementId": "llm-permanent-fail-manual-1",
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

**Resposta esperada**

* status HTTP `202 Accepted`

**Logs esperados no terminal**

* `webhook.received`
* `job.enqueued`
* `job.processing_started` com `attempts: 1`
* `job.dead_lettered`

Tambem deve aparecer um log de erro com `reason: "PERMANENT_BUSINESS_RULE_ERROR"`.

**Comportamento esperado**

* nao deve haver `job.retry_scheduled`
* nao deve haver segunda tentativa
* o job deve ir direto para a DLQ

**Conferencia opcional**

Fazer um `GET` em `http://localhost:3000/health`.

Esperado:

* `status: "degraded"`
* `deadLetter: 1`
