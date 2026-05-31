# ADR-0001 - Uso de Fila em Memoria na POC

## Contexto

A aplicacao precisa demonstrar processamento assincrono sem adicionar dependencias de infraestrutura externas.

O objetivo principal da POC e validar o desacoplamento entre o webhook e o processamento realizado pela LLM, sem perder de vista contratos que facilitem a futura migracao para um broker real.

---

## Decisao

Utilizar uma fila em memoria implementando o padrao Producer/Consumer.

A fila em memoria deve expor um contrato conceitual de broker, com operacoes equivalentes a:

* `enqueue`
* `reserve`
* `ack`
* `retry`
* `deadLetter`
* `stats`

Para simplificar concorrencia na POC, o processamento pode iniciar com um unico consumer serial, desde que o contrato permita evolucao futura para multiplos consumers.

---

## Consequencias Positivas

* simplicidade de implementacao
* execucao local imediata
* facilidade de testes
* sem necessidade de infraestrutura externa
* permite validar semantica basica de processamento assincrono
* reduz acoplamento entre regra de negocio e mecanismo de fila

---

## Consequencias Negativas

* perda de mensagens em caso de reinicio
* ausencia de persistencia
* sem escalabilidade horizontal
* nao adequada para producao
* replay depende do estado interno do processo
* limites de concorrencia e capacidade sao artificiais em relacao a um broker real

---

## Evolucao

Substituir a fila em memoria por RabbitMQ ou BullMQ em ambiente produtivo.

A implementacao da POC nao deve acoplar a logica de negocio a estruturas internas especificas da fila em memoria.
