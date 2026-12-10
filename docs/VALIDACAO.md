# Validação da versão 0.1.0 para publicação

| Verificação executada | Resultado |
| --- | --- |
| Suíte automatizada do servidor | 7 testes aprovados no Node.js 24.24.0 e 26.13.0, cobrindo saúde, convites, oito vagas, autorização, configuração, revisão, presença, reconexão e expiração. |
| Compatibilidade de lobby v1 | O validador do cliente aceitou as mensagens emitidas pelo servidor com uma a oito vagas. Foi utilizado somente para a verificação local. |
| HTTPS e WSS em loopback | O teste com duas conexões confirmou saúde, página de erro, criação de sala, entrada por convite, estado de pronto e encerramento. Caddy 2.11.9 e certificado de teste confiável para o processo de verificação. |
| Arquivos de implantação | Docker Compose e Caddyfile validados. Os dois scripts de shell passaram na verificação de sintaxe do Bash. |
| Dependências e conteúdo do ZIP | Instalação via lockfile, licença de `ws` conferida e lista de arquivos revisada para distribuição. |

A execução dos contêineres em VPS, a emissão de certificado público e a integração com o aplicativo Android ficam para a ativação do serviço.
