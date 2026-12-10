# Licenciamento do servidor

Waldergreys Dev disponibiliza o código original e a documentação do **CritterKart-Server** sob a licença MIT. A licença cobre o componente servidor. O jogo, a marca, os catálogos reais, a arte, os modelos, a trilha, as credenciais e demais recursos privados ficam fora dela. [Licença do servidor](../LICENSE)

| Componente | Licença | Escopo da auditoria |
| --- | --- | --- |
| `ws` 8.23.2 | MIT | Única dependência npm instalada pelo lockfile. O aviso é uma cópia do arquivo do pacote. [Aviso original](../third-party/ws-LICENSE.txt) |
| Node.js 24.24.0 | MIT para o núcleo, com avisos próprios para bibliotecas incorporadas | O Dockerfile referencia a imagem oficial sem redistribuí-la no ZIP. [Licenças da versão](https://github.com/nodejs/node/blob/v24.24.0/LICENSE) |
| Caddy 2.11.9 | Apache-2.0 para o Caddy | O Compose referencia a imagem oficial sem redistribuí-la no ZIP. [Licença da versão](https://github.com/caddyserver/caddy/blob/v2.11.9/LICENSE) |

A auditoria confirmou a compatibilidade com MIT para a distribuição deste repositório. Os pares opcionais `bufferutil` e `utf-8-validate` estão fora do lockfile e da instalação padrão. A camada base dos contêineres e seus componentes conservam suas próprias licenças e avisos. O manifesto npm mantém `private: true` para evitar publicação acidental no registro npm.
