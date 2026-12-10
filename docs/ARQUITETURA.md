# Arquitetura do servidor

O servidor implementa as operações de lobby e produz o objeto `room` descrito pelo protocolo v1. Um catálogo local fornece somente revisão, IDs de pistas e IDs de pilotos autorizados. A validação da configuração de sala roda inteiramente no backend.

O primeiro incremento é um lobby por convite. O Node.js mantém as salas em memória e usa WebSocket para admissão, configuração inicial, presença, pronto e reconexão. O piloto pode ter até oito humanos por sala. Caddy termina HTTPS/WSS na VPS e o Compose mantém a porta do Node na rede privada.

A futura integração de corridas precisa de uma autoridade para produzir estados e resultados e de um transporte compatível no cliente Android. A cobertura deste servidor vai até a organização das salas.

## Sequência de implementação

1. Emitir mensagens de sala no formato v1 e testar a compatibilidade.
2. Implementar salas em memória, convite com prazo, credencial de anfitrião, associação da conexão à vaga, expiração, pronto e reconexão.
3. Expor a API de saúde e o WebSocket. Validar o trajeto com clientes reais e compatibilidade de revisão.
4. Preparar a imagem Linux, HTTPS, configuração local separada, instalação e instruções operacionais. Conferir o conteúdo antes de qualquer envio.
