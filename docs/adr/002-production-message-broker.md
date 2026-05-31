# ADR-0002 - Avaliacao de Brokers para Producao

## Contexto

A POC utiliza uma fila em memoria.

Entretanto, uma solucao produtiva exige persistencia, retries duraveis, DLQ, escalabilidade e semantica operacional mais proxima de mensageria real.

---

## Opcao 1 - RabbitMQ

### Vantagens

* broker maduro
* exchanges e routing
* suporte nativo a DLQ
* multiplos consumidores
* escalabilidade
* semantica explicita de `ack`, `nack` e requeue

### Desvantagens

* maior complexidade operacional
* necessidade de administrar broker

---

## Opcao 2 - BullMQ + Redis

### Vantagens

* integracao simples com Node.js
* retries nativos
* delayed jobs
* dashboard

### Desvantagens

* menos flexivel para cenarios complexos
* mais orientado a jobs do que mensageria

---

## Decisao

RabbitMQ e a recomendacao principal para producao.

BullMQ + Redis permanece como alternativa valida quando a prioridade for velocidade de implementacao.

---

## Criterios de Compatibilidade da POC com RabbitMQ

A implementacao da POC deve preservar contratos que facilitem a migracao futura. Em especial:

* `messageId` deve identificar a entrega tecnica
* `correlationId` deve ser transportado como metadado de rastreabilidade
* `headers` devem existir como metadados portaveis
* o consumer deve operar com semantica logica equivalente a `reserve`, `ack`, `retry` e `deadLetter`
* retries imediatos por reenfileiramento simples nao representam o desenho alvo de producao
* a DLQ da POC deve refletir a futura existencia de exchange e fila dedicadas

---

## Implicacao Arquitetural

A implementacao da POC nao deve acoplar a logica de negocio a detalhes da fila em memoria.
