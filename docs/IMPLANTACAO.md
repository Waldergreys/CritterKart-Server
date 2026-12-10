# Implantação na VPS

## Antes da instalação

Use uma VPS Linux com DNS apontado para ela. Libere 80/TCP para HTTP e validação do certificado, e 443/TCP para HTTPS/WSS. Restrinja o SSH ao IP administrativo conforme as opções do provedor. O Compose mantém a porta 8080 na rede dos contêineres. Use Ubuntu 24.04 para instalar o Docker pelo script. O Compose pode ser operado em outro Linux com Docker Engine e Compose v2 instalados.

## Preparar somente os dados necessários

Use o catálogo de exemplo como modelo para criar um JSON com `revision`, `trackIds` e `pilotIds`. Para a integração com um cliente, use os identificadores que o cliente reconhece e a mesma revisão que ele anuncia ao entrar no lobby. Transfira o catálogo real para a VPS por um canal privado e mantenha-o fora do Git. [Catálogo de exemplo](../config/catalog.example.json)

## Instalar

Coloque os arquivos do repositório do servidor na VPS e execute os comandos a partir dessa pasta.

```sh
sudo bash scripts/preparar-vps.sh
sudo bash scripts/servidor.sh init multiplayer.seudominio.org /caminho/privado/catalogo.json
sudo bash scripts/servidor.sh start
sudo bash scripts/servidor.sh status
sudo bash scripts/servidor.sh check
```

O comando `init` cria uma credencial de anfitrião e preserva a configuração se o diretório local já existe. Ela fica em `local/servidor.env`. Entregue essa chave apenas a operadores autorizados por meio seguro. Convites e credenciais são enviados em mensagens WSS, fora de URLs e registros. Use o catálogo real e um domínio resolvido para a ativação. [Caddy e HTTPS automático](https://caddyserver.com/docs/automatic-https)

## Teste externo

Em uma máquina autorizada fora da VPS, use Node.js 24, o código do servidor e o catálogo. Configure `CK_HOST_KEY` e `CK_CATALOG_FILE` em um arquivo local privado. Rode:

```sh
npm ci --ignore-scripts
node --env-file=.env scripts/testar-vps.js https://multiplayer.seudominio.org
```

O teste verifica saúde por HTTPS, cria uma sala por WSS, entra por convite de outra conexão, confirma o protocolo v1, marca pronto e encerra a sala. Reserve a vaga de teste no limite de salas configurado.

## Operação

| Comando | Resultado |
| --- | --- |
| `sudo bash scripts/servidor.sh status` | Estado dos contêineres |
| `sudo bash scripts/servidor.sh logs` | Logs recentes da API e do Caddy |
| `sudo bash scripts/servidor.sh check` | Verificação HTTPS |
| `sudo bash scripts/servidor.sh update` | Atualização da configuração já baixada e reconstrução da imagem |
| `sudo bash scripts/servidor.sh stop` | Parada dos serviços sem remover volumes TLS |

O piloto vem limitado a uma sala e 32 conexões. O estado temporário do lobby fica em memória. Agende atualizações fora de sessões ativas, pois reiniciar o processo encerra as salas. Preserve o catálogo e a configuração privada ao restaurar a VPS. Reutilize o volume de dados do Caddy para manter o estado dos certificados.
