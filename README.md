# CritterKart Server

Servidor multiplayer do **CritterKart**, de Waldergreys Dev. A versão 0.1.0 oferece salas privadas por convite com mensagens compatíveis com o contrato de lobby v1. O backend usa Node.js 24 LTS, WebSocket e Docker Compose. O Caddy fornece HTTPS e WSS.

## Recursos

- Criação de sala por anfitrião autorizado, convite temporário e renovação pelo anfitrião.
- Até oito vagas humanas, estado de pronto, liberação de vagas e reconexão com troca de credencial.
- Validação de revisão, piloto e pista a partir de catálogo local. O contrato de sala preserva as regras já usadas pelo jogo, incluindo a exclusão da Grande Final.
- Controles de capacidade e tamanho de mensagem, expiração de sala e verificação de saúde.

A implementação atual cobre o lobby. A integração Android, as corridas, o ranking online e os resultados persistentes estão planejados para versões futuras.

## Desenvolvimento local

```sh
npm ci --ignore-scripts
npm test
```

O servidor requer `CK_HOST_KEY` com 32 bytes aleatórios em hexadecimal e `CK_CATALOG_FILE` com o caminho do catálogo. `npm start` escuta em `127.0.0.1:8080` por padrão. Para ensaios, use `config/catalog.example.json`, com identificadores fictícios.

## Implantação na VPS

O guia de implantação descreve o preparo de um catálogo, a instalação no Ubuntu 24.04, a configuração do domínio e o teste HTTPS/WSS. [Implantação](docs/IMPLANTACAO.md) · [Protocolo](docs/PROTOCOLO.md) · [Arquitetura](docs/ARQUITETURA.md) · [Validação](docs/VALIDACAO.md)

## Licença

A licença MIT cobre o código e a documentação do servidor distribuídos neste repositório. O jogo CritterKart, seu código privado, suas marcas, seus personagens, suas músicas, seus modelos e seus catálogos reais ficam fora desse escopo. A dependência `ws` mantém os avisos originais. [MIT](LICENSE) · [Licenças de terceiros](docs/LICENCIAMENTO.md)
