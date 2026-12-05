# Ajustes de interface do Valhalla ERP

Alterações aplicadas a partir de `relatorio ui e ux/report.md` e `checks-brief.md`. O trabalho cobre a apresentação do front-end, com foco em leitura, clareza dos controles e uso em telas pequenas.

| Tela ou área | O que foi ajustado | Achados do relatório |
| --- | --- | --- |
| Página inicial | “Entrar” aparece no cabeçalho do celular. O CTA principal passou a ser “Ver prévia das telas”. O texto de apresentação usa “coquetéis”, as legendas do painel ficaram maiores, os botões do rodapé ganharam área de toque e o ponto verde decorativo foi removido. As navegações têm nomes próprios. | A001, A002, A012, A029, C001, C002, C003, C014 |
| Demonstração | O topo tem um botão “Entrar” que usa a rota existente. As quatro abas ficam em uma grade de duas colunas no celular. A nota sobre dados fictícios ganhou contraste, e as legendas ficaram maiores. | A011, A012, C004, C005 |
| Login e recuperação | A área principal e o título do formulário têm hierarquia explícita. Rótulos, textos de apoio e controles do login ficaram maiores. Os erros de campo ganharam ícone e associação com o campo correspondente. | A002, A005 (apresentação), A015, A029, C007–C013, C015, C016 |
| Produtos e Categorias | As colunas principais de Produtos ficaram mais compactas. “Ações” permanece visível ao rolar lateralmente quando há indicadores extras. A célula da caixa de seleção deixou de mostrar reticências. Os menus de linha têm o rótulo “Ações” e o atalho de Categorias passou a ser “Ver produtos”. | A008, A010, A026, A028 |
| Tabelas no celular | Produtos, Validades, Reposição e sessões de Caixa exibem os registros em cartões com campos rotulados. “Mostrar todas as colunas” revela as informações no próprio cartão. Controles de ordenação, seleção, paginação e ações existentes continuam disponíveis. | A007, A014 |
| Estoque e Dashboard | As faixas de validade têm ícones distintos. A faixa de 8 a 30 dias ganhou cor informativa própria. A barra de distribuição tem separação entre segmentos e hachura na faixa de atenção. Na Reposição, “Zerado” e “Crítico” se distinguem por ícone e cor. | A009, A021, A023 |
| Barra lateral, filtros e Caixa | “Sair”, “Limpar filtros”, “Atualizar” e “Ações” têm rótulos visíveis nos espaços previstos. A conta da barra lateral identifica o menu de aparência. Os erros já exibidos na abertura de turno ganharam ícone, contraste e o prefixo “Erro”. | A002, A010, A024, A028 |
| Relatórios e Configurações gerais | Horários e Canais usam a concordância de “venda” e “vendas”. Os limites de 80% e 95% da Curva ABC aparecem na legenda, fora da série. O CNPJ gravado é apresentado com pontuação até o início da edição. | A027, A028, A031 (exibição) |

## Escopo funcional

Os fluxos de login, recuperação e alteração de senha seguem as regras existentes. Mudanças de ordenação de contas a pagar, de limpeza do campo de categoria, de destino dos links de perfil, de foco e teclado, de opções da paleta e de controles dos gráficos ficaram fora desta entrega. Os nomes próprios das bebidas da demonstração foram preservados.

## Validação

- `npm run lint` e `npm run build` concluídos. O lint emitiu um aviso de Fast Refresh em `src/app/panelRoutes.jsx` e o build emitiu um aviso de tamanho do bundle.
- `node --test tests/*.test.js` passou com 51 testes.
- Dez cenários selecionados passaram no Playwright com a API interceptada, incluindo a página inicial e a prévia em 390 × 844, Produtos em 1440 × 900, cartões de estoque no celular e sessões de Caixa. Os cenários de Produtos e Configurações foram repetidos após o ajuste visual final.

