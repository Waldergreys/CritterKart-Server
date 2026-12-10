# Protocolo do lobby WebSocket

O serviço usa `GET /healthz` e upgrade em `/ws`. Envie mensagens JSON de texto com `v: 1`, `type` e um `id` alfanumérico com hífen ou sublinhado. As respostas de requisição repetem o `id`. Os eventos de sala são espontâneos e podem chegar antes da resposta de sessão. Em implantação remota, use WSS.

| Mensagem | Campos adicionais | Resposta |
| --- | --- | --- |
| `room.create` | `build`, `pilotId`, `hostKey`, `config` | `session` com sala, ID do participante, credencial de reconexão, convite e prazo |
| `room.join` | `build`, `pilotId`, `invite` | `session` com sala, ID do participante e credencial de reconexão |
| `room.resume` | `build`, `roomId`, `token` | `session` para a mesma vaga, com nova credencial |
| `lobby.ready` | `ready` booleano | `ok` |
| `room.invite` | Conexão do anfitrião | `ok` com novo convite e prazo. Substitui o código anterior. |
| `room.leave` | Conexão associada à vaga | `ok`. Quando o próprio anfitrião sai, a sala é encerrada. |
| `room.close` | Conexão do anfitrião | `ok` |

A configuração `config` contém exatamente cinco campos.

| Campo | Valores aceitos |
| --- | --- |
| `trackId` | Identificador permitido pelo catálogo |
| `physics` | `classic`, `ctr` ou `arcade` |
| `difficulty` | `easy`, `normal`, `hard` ou `expert` |
| `laps` | Inteiro de 1 a 99 |
| `items` | Booleano |

O `build` deve coincidir com `revision` do catálogo. A resposta `room` contém `v`, `type`, `roomId`, `revision`, `mode`, `visibility`, `phase`, `hostId`, `config` e `participants`. Neste servidor, `mode` é `online`, `visibility` é `private` e `phase` é `lobby`. Cada participante contém `id`, `kind` igual a `human`, `pilotId` e `slot` de 0 a 7.

A presença e o estado de pronto chegam em `lobby.status`, com `roomId`, `revision` e lista `members` de `participantId`, `connected` e `ready`. Ao fechar, o servidor envia `room.closed` com `roomId` e `reason`.

Convites ficam ativos por até 10 minutos. A sala expira em até 30 minutos e reserva uma vaga desconectada por até 60 segundos. A perda da vaga do anfitrião encerra a sala. A troca da credencial de reconexão invalida a anterior. Códigos de erro incluem `invalid_message`, `build_mismatch`, `room_full`, `invite_unavailable`, `resume_unavailable`, `host_required` e `unsupported_type`.

O cliente recebe seu ID do servidor. O servidor controla participantes, revisão e estado de pronto. O lobby recusa mensagens de corrida.
