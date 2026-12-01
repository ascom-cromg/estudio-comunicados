# Estúdio de Comunicados CRO-MG

Aplicação estática para gerar comunicados institucionais em PNG. Não depende de serviços de IA, APIs ou conexões Trello. Os textos e rascunhos são locais ao navegador.

## Recursos

- Modelo de comunicado de texto e de tabela de funcionamento.
- Calendário com dia da semana, próxima data sugerida ao adicionar coluna e seletores de funcionamento (Normal, Aberto, Fechado, Até, A partir de, intervalo e texto personalizado).
- Preenchimento em lote de toda a tabela, de uma data ou de uma delegacia; ajustes individuais para exceções. Horas incompletas e intervalos invertidos bloqueiam a exportação. “Normal” não presume um expediente cadastrado.
- Visualização automática: apresenta datas com atendimento comum uma única vez, reúne delegacias com a mesma programação e destaca exceções com seu escopo explícito. Datas iguais são enumeradas, nunca convertidas em períodos presumidos. Usa a tabela quando ela oferece melhor leitura; a opção “Tabela completa” também pode ser escolhida manualmente.
- A visão automática suprime apenas o texto genérico inicial do modelo e assuntos que repetem o cabeçalho. Motivos específicos, observações e dados originais do rascunho são preservados.
- Rascunhos anteriores preservam datas e textos personalizados. Datas do calendário também são salvas e exportadas no projeto.
- Feed 1080 × 1350 e Story 1080 × 1920, com exportação opcional em largura dupla.
- Comunicado de texto com o fundo original enviado pelo proprietário. O formato Story redistribui somente a faixa central, preservando as proporções do cabeçalho e da assinatura.
- Funcionamento com composição própria em Canvas: cabeçalho tipográfico “Atenção ao horário de funcionamento”, relógio vetorial, tabela com datas e dias da semana, destaques para os estados de atendimento e assinatura institucional original no rodapé. Não desenha o fundo ou o título do modelo de comunicado por baixo.
- Ajuste automático de texto, alinhamento, escala e posição. Bloqueio de exportação quando o conteúdo excede o espaço disponível.
- Salvamento automático da edição, até 30 versões nomeadas pelo conteúdo e importação/exportação JSON.
- Fontes Montserrat servidas localmente; exportação Canvas sem dependências.

## Uso

Abrir o Site, escolher o tipo, editar o conteúdo, conferir a prévia, revisar as informações e baixar o PNG. A tabela inicia com datas e horários de exemplo, que devem ser substituídos pelos dados reais. Nenhum conteúdo é publicado automaticamente em redes sociais.

## Modelo por delegacia

Em **Funcionamento → Modelo de Funcionamento**, escolha **Comunicado oficial · por delegacia** para cadastrar faixas de atendimento. O nome da delegacia fica sobre fundo branco, os períodos abertos aparecem em verde e os fechados em vermelho. É possível copiar os horários para as delegacias selecionadas e ajustar exceções; delegacias com a mesma programação aparecem agrupadas.

Os horários devem ser informados e revisados pelo usuário. Faixas incompletas, invertidas ou sobrepostas bloqueiam a exportação. O botão **Usar exemplo** carrega apenas uma demonstração editável.

## Executar localmente

O projeto usa HTML, CSS e JavaScript com módulos nativos. Não há instalação de dependências ou etapa de build. Depois de clonar o repositório, inicie um servidor HTTP na pasta `dist/`:

```sh
git clone https://github.com/ascom-cromg/estudio-comunicados.git
cd estudio-comunicados
python3 -m http.server 8080 --directory dist
```

Abra **http://localhost:8080** no navegador. Use um servidor HTTP em vez de abrir `index.html` diretamente, pois a aplicação carrega módulos, imagens e fontes locais.

## Estrutura e hospedagem

- `dist/index.html`: interface do editor.
- `dist/app.js` e `dist/styles.css`: interação, renderização e apresentação.
- `dist/hours-model.js`: agrupamento das informações por data.
- `dist/routine-model.js` e `dist/routine-renderer.js`: horários por delegacia e faixas coloridas.
- `dist/assets/`: fundos institucionais, ícone e fontes locais.
- `tests/`: testes dos modelos de agrupamento e validação.
- `.openai/hosting.json`: identificação da hospedagem original no Sites.

Para hospedar em outro serviço estático, publique o conteúdo de **`dist/`** como raiz do site, mantendo seus caminhos relativos. A configuração do Sites não é necessária para executar a aplicação fora dele. Este repositório não ativa a hospedagem GitHub Pages automaticamente.

## Verificações

Requer uma versão atual do Node.js com suporte a `node --test`.

```sh
node --test tests/*.test.mjs
node --check dist/app.js
node --check dist/routine-renderer.js
```

Os testes verificam a preservação de cada combinação de data e delegacia, agrupamentos sem omissões, horários inválidos e importações de projetos.

## Dados e transferência

Textos e rascunhos ficam no armazenamento local de cada navegador. Eles não fazem parte do código no GitHub e não acompanham automaticamente uma troca de endereço ou dispositivo. Use **Meus rascunhos → Exportar projeto** no endereço anterior e **Importar projeto** no novo endereço para transportar uma edição.

Importação da versão 10 do [Estúdio de Comunicados no Sites](https://cromg-comunicados.luizfelipedsf.chatgpt.site), com origem no commit `1cdb526ed748a18b804f288ef094e662403432bd`. Código, imagens, fontes e testes foram preservados. A transferência inclui o código atual, sem copiar as credenciais ou o histórico Git interno da hospedagem.
