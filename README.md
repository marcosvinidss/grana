# Grana

Controle financeiro pessoal: um app escuro e minimalista para o celular e o computador.

- **Quanto posso gastar hoje**, calculado com as rendas, as contas fixas, as parcelas das dívidas e o que você já gastou no mês.
- **Contas e lembretes por e-mail** (INSS, fatura, aluguel…) até você marcar "paguei".
- **Plano para sair das dívidas**, pagando primeiro a de maior juros ou a menor.
- **Caixinhas** com limite por categoria.
- **Nubank e Inter**: automático pelo Meu Pluggy (Open Finance) ou importando o arquivo CSV/OFX.

## Como funciona

```
iPhone / computador  →  App (GitHub Pages)  →  Ponte (Google Apps Script)  →  Planilha Google
                         este repositório        apps-script/Code.gs           seus dados
```

- O **app** fica neste repositório e é publicado pelo GitHub Pages. Ele **não guarda dados**.
- Os **dados** ficam numa planilha no seu Google Drive.
- A **ponte** é um script pequeno, preso à planilha. Ela só responde a quem tiver a sua **chave**, e também envia os lembretes e busca as transações no Pluggy.

## Instalação

### 1. Planilha e ponte (uma vez)
1. Abra **sheets.new** e dê o nome **Grana** à planilha.
2. No menu, clique em **Extensões → Apps Script**.
3. No arquivo `Código.gs`, apague tudo e cole o conteúdo de [`apps-script/Code.gs`](apps-script/Code.gs). Salve com ⌘ + S.
   Se você tinha criado um arquivo **Index** na versão anterior, apague-o (⋮ → Excluir).
4. Escolha a função **setup** e clique em **Executar**. Autorize quando o Google pedir: **Revisar permissões → sua conta → Avançado → Acessar Grana → Permitir**.
5. Embaixo aparece o **Registro de execução**, com a linha `Sua chave do Grana: …`. **Copie a chave.** Ela é a sua senha: não a coloque em nenhum lugar público.
6. Escolha **instalarLembretes** e clique em **Executar**.
7. Clique em **Implantar → Nova implantação → ⚙️ App da Web**:
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**. Precisa ser assim para o app no GitHub conseguir falar com a ponte; sem a chave, ela não devolve nada.
8. Clique em **Implantar** e copie a **URL do app da Web** (termina em `/exec`).

### 2. Conectar o app
1. Abra **https://marcosvinidss.github.io/grana/** no computador.
2. Cole a URL da ponte e a chave, depois clique em **Conectar**.
3. Para o iPhone, vá em **Ajustes → Copiar link para outro aparelho**, mande o link para você e abra no **Safari**. O iPhone já entra conectado.
4. No Safari, toque em **Compartilhar → Adicionar à Tela de Início**.

### 3. Primeiros ajustes
- **Ajustes → Rendas:** coloque o nome, o valor e o dia de cada renda fixa. No campo "Como aparece no extrato", escreva o nome com que o pagamento chega no banco.
- **Contas → INSS:** coloque o valor e o dia certos. Cadastre também as outras contas que você costuma esquecer.
- **Dívidas:** cadastre cada uma com saldo, juros ao mês e parcela.
- **Ajustes → Enviar e-mail de teste.**

## Quando o código mudar
- **App (`index.html`):** basta fazer push neste repositório. O GitHub Pages atualiza sozinho.
- **Ponte (`apps-script/Code.gs`):** cole o código novo no Apps Script e rode **setup**, que não apaga dados. Depois vá em **Implantar → Gerenciar implantações → ✏️ → Versão: Nova versão → Implantar**. A URL continua a mesma.

## Segurança
- A chave está guardada só no navegador de cada aparelho que você conectou e nas propriedades do script.
- Se achar que alguém viu a chave, rode **trocarChave** no Apps Script e conecte seus aparelhos de novo.
- Para ver o app sem conectar nada, abra o site e toque em **ver com dados de exemplo**.

## Ligar o Nubank e o Inter

O Grana tem duas formas de puxar seus gastos. Elas podem funcionar juntas: o que já entrou por uma não é lançado de novo pela outra.

### Forma 1: automática, pelo Meu Pluggy (Open Finance)
Você autoriza o compartilhamento pelo app do próprio banco e não entrega sua senha para ninguém. Depois de configurado, o Grana busca as transações novas a cada 6 horas.

1. Crie uma conta em **meu.pluggy.ai** e conecte o **Nubank** e o **Inter**. A autorização é feita no app de cada banco.
2. Crie uma conta em **dashboard.pluggy.ai**.
3. No painel, inclua o conector **MeuPluggy** na sua aplicação e crie uma **Aplicação de Desenvolvimento**. Anote o **Client ID** e o **Client Secret**.
4. Ainda no painel, abra a aplicação de **Demo** e autorize o MeuPluggy **uma vez para cada banco**. Cada autorização cria uma conexão com um **Item ID**; copie os dois IDs.
5. No Grana, vá em **Ajustes → Bancos → Conectar Nubank e Inter**, cole o Client ID, o Client Secret e os dois Item IDs separados por vírgula, e salve. A primeira busca acontece na hora.

**Pontos de atenção:**
- O painel da Pluggy fala em um período de teste de 15 dias. Não ficou claro se a aplicação de desenvolvimento continua funcionando depois disso. Se a busca começar a dar erro, o aviso aparece em Ajustes → Bancos e a Forma 2 continua funcionando.
- O Client Secret vale 180 dias. Quando vencer, gere outro no painel e cole em "Alterar conexão".
- Há relatos de que os dados de **cartão do Nubank** por essa via às vezes falham. Se as compras do cartão não aparecerem, use a Forma 2 para a fatura.

### Forma 2: importar o arquivo (2 minutos por semana)
1. No app do banco, exporte o extrato da conta ou a fatura do cartão em **CSV** ou **OFX**. O Nubank e o Inter oferecem essa opção na tela de extrato e na de fatura; o arquivo costuma chegar por e-mail ou ir para a pasta Arquivos.
2. No Grana, vá em **Ajustes → Importar extrato ou fatura** e escolha o arquivo.
3. Confira a prévia: dá para trocar a categoria de cada item antes de importar. O Grana reconhece sozinho se o arquivo é de cartão ou de conta e de qual banco; se errar, é só trocar.

### O que o Grana faz com cada transação
- **Pagamento de fatura, aplicação, resgate, transferência entre contas:** ignora, porque não é gasto.
- **Depósito de uma renda fixa:** ignora, porque já é contado como renda. Isso depende do campo "Como aparece no extrato" da renda estar preenchido.
- **Pagamento do INSS (GPS), da fatura ou de uma conta cadastrada:** marca a conta como **paga** e o lembrete para. Ajuste as palavras de cada conta no campo "Como aparece no extrato".
- **Gasto que você já lançou à mão** (mesmo valor, até 3 dias de diferença): reconhece e não duplica.
- **O resto:** vira lançamento, com a categoria definida pelas **Regras** (iFood → Comida fora, Uber → Transporte…). Entradas que não são renda fixa entram como **Freela**.

**Para ensinar o app:** toque num lançamento que veio do banco e troque a categoria. Ele pergunta se deve criar uma regra e se deve corrigir os lançamentos parecidos.
