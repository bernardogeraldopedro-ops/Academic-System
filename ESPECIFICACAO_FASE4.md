# Academy System 2.0 - Especificação Consolidada da Fase 4

## Estado do documento

Esta especificação atualiza o Planeador Académico para integrar desenvolvimento académico, físico, pessoal e recuperação. O objetivo deste documento é definir o comportamento e a arquitetura antes da implementação.

Não implementa funcionalidades, não altera código, não altera dados e não executa migrações.

---

## 1. Arquitetura funcional atualizada

O sistema continua organizado por módulos independentes sobre uma persistência IndexedDB local.

### Áreas funcionais

| Área | Utilização |
|---|---|
| Académica | Estudos por disciplina, exercícios, trabalhos, revisões e preparação de avaliações |
| Física | Registo de sessões físicas realizadas e acompanhamento da meta diária |
| Pessoal | Leituras, competências, conhecimentos, organização e hábitos positivos |
| Recuperação | Registo opcional de descanso, sono e pausas |

### Separação essencial

- Uma **actividade** representa trabalho planeado ou acompanhado.
- Uma **sessão física** representa uma actividade física efectivamente realizada.
- Sessões físicas não são actividades planeadas e não devem gerar XP.
- Missões, actividades e sessões físicas mantêm entidades e regras independentes.
- A conclusão de uma actividade não concede XP automaticamente.
- Não existem penalizações por recuperação, descanso ou meta física não atingida.

---

## 2. Modelo de dados definitivo

## 2.1 Entidade Activity

Armazena actividades planeadas ou acompanhadas das quatro categorias.

| Campo | Tipo | Obrigatório | Regras |
|---|---|---:|---|
| id | string | Sim | Identificador único |
| title | string | Sim | Após remover espaços no início e no fim, deve ter entre 1 e 100 caracteres |
| description | string | Não | Opcional; máximo de 500 caracteres |
| category | enum string | Sim | `academic`, `physical`, `personal`, `recovery` |
| dueDate | string | Não | Formato real `YYYY-MM-DD` ou `null` |
| subjectId | string ou null | Sim | Obrigatório e correspondente à disciplina apenas em actividade académica associada; deve ser `null` nos restantes casos |
| subjectName | string ou null | Sim | Obrigatório e correspondente ao nome da disciplina apenas em actividade académica associada; deve ser `null` nos restantes casos |
| priority | enum string | Sim | `low`, `medium`, `high` |
| status | enum string | Sim | `planned`, `in_progress`, `completed`, `cancelled` |
| durationMinutes | integer | Não | Opcional para actividades planeadas; quando informado, deve ser um inteiro positivo |
| createdAt | timestamp string | Sim | Timestamp ISO válido |
| updatedAt | timestamp string | Sim | Timestamp ISO válido |
| completedAt | timestamp string | Não | Obrigatório quando `status` é `completed`; deve ser `null` nos restantes estados |

Exemplo conceptual:

```text
{
  id,
  title,
  description,
  category: "academic",
  dueDate: "2026-12-10",
  subjectId,
  subjectName,
  priority: "high",
  status: "planned",
  durationMinutes: 60,
  createdAt,
  updatedAt,
  completedAt: null
}
```

### Regras da actividade

1. `title` é obrigatório; depois de remover espaços no início e no fim, deve conter entre 1 e 100 caracteres.
2. `description` é opcional e, quando informado, não pode exceder 500 caracteres.
3. `category` aceita apenas `academic`, `physical`, `personal` ou `recovery`.
4. `priority` aceita apenas `low`, `medium` ou `high`; `status` aceita apenas `planned`, `in_progress`, `completed` ou `cancelled`.
5. `dueDate`, quando informado, deve ser uma data real no formato `YYYY-MM-DD`.
6. Uma actividade `academic` associada a uma disciplina exige `subjectId` e `subjectName`, ambos não nulos e correspondentes.
7. Uma actividade `academic` sem disciplina associada deve possuir `subjectId: null` e `subjectName: null`.
8. Actividades `physical`, `personal` e `recovery` devem possuir `subjectId: null` e `subjectName: null`.
9. Nunca aceitar `subjectName` isolado ou `subjectId` sem o correspondente.
9. Os IDs são obrigatórios, não vazios e únicos dentro da store.
10. `durationMinutes` é opcional para actividades planeadas; quando informado, deve ser um número inteiro positivo.
11. O estado `overdue` não é persistido. É calculado pelo sistema quando `dueDate` é anterior ao dia actual e `status` não é `completed` nem `cancelled`.
12. Uma actividade concluída nunca fica `overdue`.
13. A actividade não possui qualquer campo de XP.
14. Concluir uma actividade não altera perfil, XP, níveis, patentes ou eventos de XP.

## 2.2 Entidade PhysicalSession

A entidade separada `PhysicalSession` é preferível a guardar sessões realizadas na entidade `Activity`. Uma sessão física representa facto realizado, enquanto `Activity` representa intenção ou acompanhamento planeado.

| Campo | Tipo | Obrigatório | Regras |
|---|---|---:|---|
| id | string | Sim | Identificador único |
| activity | string | Sim | Não vazio; exemplo: caminhada, alongamento ou exercício corporal |
| date | string | Sim | Formato real `YYYY-MM-DD` |
| durationMinutes | integer | Sim | Deve ser positivo |
| observation | string | Não | Texto opcional |
| createdAt | timestamp string | Sim | Timestamp ISO válido |
| updatedAt | timestamp string | Sim | Timestamp ISO válido |

Exemplo conceptual:

```text
{
  id,
  activity: "Caminhada",
  date: "2026-11-25",
  durationMinutes: 30,
  observation: "Ritmo moderado",
  createdAt,
  updatedAt
}
```

### Regras da sessão física

1. A sessão não possui `subjectId` nem associação a disciplinas.
2. Podem existir várias sessões no mesmo dia.
3. O ID é obrigatório, não vazio e único dentro da store.
4. `date` deve ser uma data real no formato `YYYY-MM-DD`.
5. `durationMinutes` é obrigatório e deve ser um número inteiro positivo.
6. O total diário é calculado somando `durationMinutes` de todas as sessões da data.
7. O progresso diário é calculado como `min(total, meta)` ou como percentagem baseada no total, sem penalização.
8. Um valor acima da meta pode ser apresentado como realizado, mas não deve incentivar excesso.
9. Sessões não devem ser convertidas em missões.
10. Sessões não concedem XP.

## 2.3 Meta física

A meta inicial é 60 minutos por dia.

A meta deve ser:

- Configurável no Perfil.
- Guardada na store `settings`.
- Representada por um inteiro positivo em minutos.
- Isolada da XP e das missões.
- Aplicável a todos os dias e recalculada automaticamente.

Estrutura recomendada:

```text
{
  id: "physicalDailyGoal",
  minutes: 60
}
```

Se não existir, o valor usado por leitura é 60 sem apagar dados antigos. Durante o restauro, se o backup não contiver a configuração `physicalDailyGoal`, deve ser criada com `minutes: 60`.

---

## 3. Relações entre entidades

```text
subjects 1 ---- 0..N activities (apenas subjectId em actividades académicas)
physicalSessions ---- nenhuma relação obrigatória com subjects
activities ---- independente de missions
missions ---- independente de activities e physicalSessions
xpEvents ---- independente de activities e physicalSessions
settings ---- contém a configuração physicalDailyGoal
physicalDailyGoal ---- configuração armazenada em settings, não uma store própria
```

`subjectName` é uma redundância controlada utilizada pela interface e por validações de backup. Não substitui `subjectId`. O nome deve ser sempre sincronizado com a disciplina referenciada.

Não criar relacionamento físico entre sessão física e disciplina, missão ou XP.

---

## 4. IndexedDB e migração

## 4.1 Estado conhecido

A arquitectura actual usa IndexedDB `academy-system`, versão 2, com oito stores:

```text
profile
missions
subjects
calendar
focusSessions
achievements
xpEvents
settings
```

A arquitectura final possui exactamente **10 stores**:

1. `profile`
2. `missions`
3. `subjects`
4. `calendar`
5. `focusSessions`
6. `achievements`
7. `xpEvents`
8. `settings`
9. `activities`
10. `physicalSessions`

Não existe uma store separada para `physicalDailyGoal`; esta configuração permanece em `settings`.

## 4.2 Versão alvo

A especificação anterior planeava uma versão 3 com o novo store `activities`. Para acomodar separadamente as sessões realizadas, a versão definitiva é **IndexedDB versão 4**.

Migração documentada:

| Versão | Alteração |
|---|---|
| 2 | Arquitectura existente com as oito stores antigas |
| 3 | Acrescenta a store `activities` |
| 4 | Acrescenta a store `physicalSessions` |

A versão alvo permanece **4**. Se a aplicação actualizar directamente da versão 2 para a versão 4, o mesmo evento `onupgradeneeded` deve criar `activities` e `physicalSessions`. Não é necessário nem permitido exigir uma abertura intermédia na versão 3.

As novas stores usam `keyPath: "id"`:

```text
activities
physicalSessions
```

A meta diária não exige store própria e permanece em `settings`.

## 4.3 Migração

- Nenhuma store existente será removida.
- Nenhuma store antiga será apagada ou recriada desnecessariamente; a migração apenas cria as stores novas que ainda não existam.
- Nenhum registo existente será transformado numa sessão física.
- Dados antigos permanecem intactos.
- A actualização da versão 2 directamente para a versão 4 cria ambas as stores novas na mesma operação `onupgradeneeded`.
- `activities` começa vazia numa instalação nova ou migração.
- `physicalSessions` começa vazia numa instalação nova ou migração.
- A meta física fica em 60 minutos por dia até ser alterada pelo utilizador.
- A abertura da base termina apenas depois de todas as stores necessárias existirem.
- Falhas de migração não devem apresentar estado parcial como concluído.

---

## 5. Estratégia de backup e restauro

## 5.1 Versões de backup

O modelo seguinte mantém compatibilidade com o histórico existente:

| Versão | Stores |
|---|---|
| V1 | 8 stores: os oito stores existentes originais |
| V2 | 9 stores: os oito originais mais `activities` |
| V3 | 10 stores: os oito originais mais `activities` e `physicalSessions` |

O Backup V3 é a versão exportada pela aplicação e deve exportar e restaurar todas as dez stores. Nenhuma das dez stores é substituída por uma store própria para `physicalDailyGoal`.

### Compatibilidade

- Backup V1 deve ser aceite.
- Backup V2 deve ser validado integralmente.
- Backup V3 deve ser validado integralmente.
- Versões superiores devem ser rejeitadas.
- Backups pertencentes a outra aplicação devem ser rejeitados.

## 5.2 Restauro de backup antigo

Ao importar V1 ou V2:

1. Validar integralmente todos os dados presentes.
2. Apresentar aviso explícito de que stores novas ficarão vazias.
3. No caso de V1, informar que `activities` e `physicalSessions` ficarão vazias.
4. No caso de V2, informar que `physicalSessions` ficará vazia.
5. Se o backup não contiver a configuração `physicalDailyGoal`, restaurar a configuração padrão de 60 minutos; se a contiver, restaurar o valor guardado.
6. O utilizador deve confirmar explicitamente a restauração.
7. Cancelar não altera nenhum dado actual.

O restauro só pode começar após validação completa. Não são permitidos padrões de restauração parcial.

## 5.3 Transacção única

O restauro deve:

- Abrir uma única transacção IndexedDB abrangendo todas as stores alvo.
- Limpar e restaurar todas as stores de dados nessa mesma transacção. Para backup V1 ou V2, as novas stores não pertencentes ao formato ficam vazias.
- Aplicar `physicalDailyGoal` na store `settings` dentro da mesma transacção:
 - Em V3, preservar o valor personalizado quando estiver presente.
 - Em V1 ou V2, restaurar as configurações existentes no backup e, caso não exista `physicalDailyGoal`, inserir `{ id: "physicalDailyGoal", minutes: 60 }`.
- Restaurar substitutivamente as configurações presentes no backup.
- Não misturar ou preservar configurações actuais que não estejam presentes no próprio backup.
- Preservar todas as outras configurações que estejam presentes no próprio backup.
- Uma restauração V3 que não contenha `physicalDailyGoal` também deverá inserir o valor padrão de 60 minutos.
- Não utilizar dados actuais para preencher configurações antigas do backup, excepto a meta física padrão.
- Para stores novas vazias em backup antigo, executar `clear`.
- Confirmar sucesso apenas quando `transaction.oncomplete` ocorre.
- Executar rollback integral em qualquer falha, incluindo nas alterações à store `settings`.
- Preservar integralmente todos os dados actuais se o utilizador cancelar ou se o restauro falhar.

`validateBackup()` não pode iniciar a transacção.

## 5.4 Validação obrigatória

Todos os dados são validados antes da transacção.

Validar:

- Estrutura do envelope e `appId`.
- Versão suportada.
- Timestamp de criação do backup.
- Presença e tipo de todas as secções aplicáveis.
- IDs obrigatórios e não vazios.
- IDs duplicados dentro de cada store.
- Campos obrigatórios.
- Tipos de dados.
- Título de actividade obrigatório, com 1 a 100 caracteres depois de remover espaços no início e no fim.
- Descrição de actividade opcional, com máximo de 500 caracteres.
- Categorias (`academic`, `physical`, `personal`, `recovery`), prioridades (`low`, `medium`, `high`) e estados (`planned`, `in_progress`, `completed`, `cancelled`) limitados aos valores definidos.
- Duração opcional para actividades planeadas; se informada, deve ser um número inteiro positivo.
- Duração obrigatória e positiva, como número inteiro, em sessões físicas.
- Datas reais no formato `YYYY-MM-DD`, sem datas impossíveis.
- Timestamps ISO válidos.
- Consistência de `completedAt`.
- Perfil principal único.
- Estrutura e tipos das restantes stores existentes.
- Relações entre actividades académicas e disciplinas.
- Relações entre `subjectId` e `backup.data.subjects`.
- Configuração `physicalDailyGoal`, quando presente: ID `physicalDailyGoal` e `minutes` como número inteiro positivo.

### Regra de disciplinas

Para cada actividade `academic`:

1. Se houver disciplina associada, `subjectId` e `subjectName` devem ser ambos não nulos.
2. Se não houver disciplina associada, ambos devem ser `null`.
3. Nunca aceitar apenas `subjectId` ou apenas `subjectName`.

Quando ambos estiverem presentes:

1. Procurar uma disciplina em `backup.data.subjects` com o mesmo ID.
2. Rejeitar o backup se a disciplina não existir.
3. Rejeitar o backup se `subjectName` não corresponder exactamente ao campo `name` da disciplina encontrada.
4. Tratar `subjectId` sem `subjectName` como inválido e vice-versa.

Actividades não académicas não podem ter `subjectId` nem `subjectName` associados.

### Datas

Uma validação de data deve confirmar explicitamente o formato `YYYY-MM-DD`, o ano, o mês e o número real de dias do mês. Não pode criar nem converter datas em UTC para validação ou comparação.

Para validar e comparar datas, utilizar sempre componentes locais ou a própria forma lexicográfica `YYYY-MM-DD`, depois de confirmar que o calendário corresponde à data. Exemplos inválidos incluem `2026-02-29` (ano não bissexto), `2026-02-31`, `2026-13-01` e `2026-00-10`.

### Consistência de conclusão

- `completedAt` deve existir e ser um timestamp válido quando `status === "completed"`.
- `completedAt` deve ser `null` quando o estado é `planned`, `in_progress` ou `cancelled`.
- `updatedAt` não pode representar uma data anterior a `createdAt`.
- Nos dados concluídos, `completedAt` não pode ser anterior a `createdAt`.

### IDs duplicados

Uma duplicação em qualquer store faz o backup inteiro falhar. Não se usam substituições silenciosas.

---

## 6. Responsabilidades dos módulos

## Dashboard

Apresentar em secções separadas:

- Progresso académico.
- Progresso físico.
- Desenvolvimento pessoal.
- Actividades de recuperação.
- Resumo da meta física diária.

O resumo físico deve mostrar total realizado no dia, meta de 60 minutos por defeito e percentagem ou barra de progresso. Não deve mostrar uma penalização.

Não misturar indicadores académicos, físicos e pessoais em uma única pontuação.

## Calendar

- Mostrar actividades académicas, físicas planeadas, pessoais e de recuperação.
- Manter identificação visual própria por categoria.
- Não apresentar sessões físicas realizadas como actividades planeadas.
- Pode apresentar sessóes realizadas numa vista distinta ou com marcação visual própria.

## Academy

- Continuar a gerir as nove disciplinas existentes.
- Permitir associação de actividades académicas às disciplinas.
- Apresentar actividades académicas separadas das restantes áreas.
- Não excluir ou substituir o controlo de progresso das disciplinas.

## Missions

- Permanecer independente de actividades e sessões físicas.
- Não completar automaticamente uma missão com base numa actividade.
- Não atribuir XP por actividades físicas, pessoais ou de recuperação.

## Evolution

- Pode apresentar histórico académico e físico em gráficos separados.
- Não combina unidades ou indicadores incompatíveis em um mesmo gráfico.
- Mantém a XP e evolução existentes como indicador independente.

## Profile

- Permitir configurar o nome e manter a identidade actual.
- Permitir configurar a meta diária de actividade física.
- Manter exportação e restauro de backup.
- Confirmar explicitamente o restauro.
- Mostrar claramente quando um backup antigo deixa stores novas vazias.

## Focus Mode

- Manter o temporizador existente.
- Não ligar automaticamente sessões físicas ao temporizador.
- Não alterar duração, regras ou XP do Focus Mode nesta fase.

---

## 7. Regras de negócio consolidadas

1. A meta inicial de actividade física é 60 minutos por dia.
2. A meta pode ser alterada futuramente.
3. Sessões físicas podem ser divididas em quantas sessões forem necessárias.
4. Cada sessão física tem data, actividade, duração positiva e observação opcional.
5. O total diário é calculado e não armazenado como duplicação.
6. Não atribuir penalizações por não atingir a meta.
7. Não incentivar excesso de exercício.
8. Descanso e recuperação são opcionais.
9. Não criar missões obrigatórias de recuperação.
10. Não atribuir XP automaticamente por nenhuma actividade.
11. Missões continuam independentes.
12. Overdue é calculado em tempo de leitura.
13. Actividades concluídas não ficam overdue.
14. Datas inválidas são rejeitadas.
15. Dados antigos continuam válidos em restauração.
16. Cancelamento preserva integralmente os dados actuais.
17. Falha de restauro executa rollback integral.
18. A interface deve manter responsividade em desktop, tablet e telemóvel.
19. O restauro usa o valor `physicalDailyGoal` do backup quando presente; caso contrário, cria a meta padrão de 60 minutos.
20. A restauração de `settings` é substitutiva: as configurações actuais não presentes no backup não são preservadas.
21. As outras configurações presentes no próprio backup são restauradas integralmente.
22. Cancelamento ou falha durante o restauro preserva todos os dados anteriores.

---

## 8. Critérios de aceitação

## Actividades

- Cada categoria pode ser criada e persistida.
- O título é obrigatório, tem 1 a 100 caracteres após remover espaços nas extremidades, e a descrição opcional não excede 500 caracteres.
- Uma duração informada é um número inteiro positivo; pode ser omitida para actividades planeadas.
- Datas informadas são reais e seguem `YYYY-MM-DD`; IDs são únicos.
- Categorias, prioridades e estados aceitam apenas os valores definidos.
- Uma actividade académica pode ser criada sem disciplina, ficando ambos os campos nulos.
- Uma actividade académica associada possui subjectId e subjectName válidos e correspondentes em backup.data.subjects.
- subjectName isolado é rejeitado.
- Actividades físicas, pessoais e de recuperação possuem ambos os campos nulos.
- Concluir uma actividade não altera XP.
- Overdue aparece apenas em actividades não concluídas e não canceladas, com vencimento passado.

## Sessões físicas

- Sessões positivas são aceites.
- Cada sessão tem ID único, data real no formato `YYYY-MM-DD` e duração obrigatória em número inteiro positivo.
- Duração zero ou negativa é rejeitada.
- Duas ou três sessões no mesmo dia somam no total.
- O histórico permite consultar sessões por data.
- Sessões não exigem disciplina.
- Sessões não são convertidas em missões ou XP.
- A meta pode ser alterada e o progresso recalculado.
- Ao restaurar, a meta do backup é usada quando presente; caso contrário, é criada a meta padrão de 60 minutos.
- A meta é restaurada na mesma transacção que as restantes stores.
- As configurações presentes no próprio backup são restauradas integralmente.
- Configurações actuais ausentes no backup não são preservadas ou misturadas.

## Desenvolvimento pessoal e recuperação

- Actividades pessoais e de recuperação podem ser criadas sem disciplina.
- Recuperação não cria penalizações.
- Descanso não é tratado como missão obrigatória.

## Compatibilidade

- A migração da versão 2 da IndexedDB cria as novas stores sem apagar existentes.
- A migração directa da versão 2 para a versão 4 cria `activities` e `physicalSessions` na mesma operação `onupgradeneeded`, sem abertura intermédia na versão 3 nem recriação de stores antigas.
- Backup V1 é aceite e restaura os oito stores originais.
- Backup V2 é aceite e restaura `activities`.
- Backup V3 exportado pelo sistema contém todas as dez stores e restaura todas elas.
- Restauro antigo deixa as novas stores vazias e exige confirmação.
- Falhas de restauro deixam os dados anteriores intactos.
- Cancelamento do restauro deixa todos os dados anteriores intactos.

## UI e desempenho

- Dashboard separa todas as áreas.
- Calendar identifica categorias por cor ou símbolo próprio.
- Academy continua a mostrar as nove disciplinas.
- Profile permite alterar a meta física.
- Layout funciona em desktop, tablet e telemóvel.
- Nenhum temporizador do Focus Mode é alterado.

---

## 9. Plano de implementação em etapas pequenas e verificáveis

### Etapa 1 - Contratos e validações de dados

- Fixar os modelos, campos obrigatórios e opcionais, enums e formatos de timestamp.
- Implementar validações de IDs únicos, títulos, descrições, durações, datas reais e enums.
- Validar relações entre actividades académicas e disciplinas e impedir disciplinas em actividades não académicas.
- Definir e testar as validações específicas de `PhysicalSession`.

### Etapa 2 - Migração IndexedDB e criação das novas stores

- Manter a versão alvo 4.
- Garantir que uma actualização directa da versão 2 para a versão 4 cria `activities` e `physicalSessions` na mesma operação `onupgradeneeded`.
- Não exigir nem implementar uma abertura intermédia na versão 3.
- Não apagar nem recriar stores antigas; definir a meta física em `settings`.
- Testar a migração e a preservação dos dados antes de avançar.

### Etapa 3 - CRUD de actividades

- Implementar criação, leitura, edição e remoção por categoria.
- Aplicar os contratos e validações definidos na Etapa 1.
- Implementar estados, prioridade e `overdue` calculado.
- Garantir que actividades não criam XP.

### Etapa 4 - CRUD de sessões físicas e cálculo diário

- Implementar criação, leitura, edição e remoção de sessões realizadas.
- Implementar soma diária e histórico.
- Implementar configuração e cálculo da meta física.
- Testar a persistência das sessões e da meta.

### Etapa 5 - Backup V3, compatibilidade V1/V2 e restauro transaccional

- Implementar exportação no envelope V3 e validar backups V1, V2 e V3.
- Implementar avisos para stores novas vazias em backups antigos.
- Restaurar `settings` a partir do backup e criar `physicalDailyGoal` quando necessário, sem misturar configurações dos dados actuais.
- Implementar restauro transaccional, incluindo rollback integral.
- Testar persistência, compatibilidade, cancelamento e falhas do restauro antes de considerar a interface concluída.

### Etapa 6 - Integração do Dashboard, Calendar, Academy e Profile

- Integrar Dashboard, Calendar, Academy e Profile.
- Manter Missions, Evolution e Focus Mode sem alterações não previstas.
- A interface só é considerada concluída depois de a persistência e o restauro terem passado os testes da Etapa 5.

### Etapa 7 - Verificação completa e testes de regressão

- Testar migração directa desde a versão 2, formatos de backup e restauro.
- Testar datas impossíveis, IDs duplicados e todos os limites de validação.
- Testar cancelamento e falha de restauro com preservação integral dos dados anteriores.
- Testar responsividade e ausência de criação automática de XP.
- Executar testes de regressão das funcionalidades existentes.

---

## 10. Riscos técnicos e soluções

| Risco | Impacto | Solução |
|---|---|---|
| Confundir sessão realizada com actividade planeada | Dados e indicadores incorrectos | Separar stores `activities` e `physicalSessions` |
| Store criada em versão incorrecta | Falha ao abrir IndexedDB | Na actualização directa da versão 2 para a 4, criar ambas as stores novas no mesmo `onupgradeneeded`, sem recriar stores antigas |
| Introdução duplicada de XP | Evolução inflacionada | Não incluir XP em actividades ou sessões e bloquear integração automática |
| Restauração parcial | Perda ou mistura de dados | Usar uma única transacção com rollback e restauração substitutiva das stores |
| Backup antigo sem novas stores | Dados faltantes interpretados como dados inválidos | Normalizar apenas na restauração confirmada, deixando stores novas vazias |
| `subjectId` sem disciplina existente | Relação inválida | Validar contra `subjects` antes da transacção |
| Nome da disciplina desatualizado | Dado inconsistente | Comparar exactamente `subjectName` e `subjectId` no backup |
| Datas JavaScript permissivas | Datas impossíveis aceites | Validação explícita ano-mês-dia |
| Meta excessiva ou negativa | UI e cálculo incorrectos | Aceitar apenas inteiro positivo |
| Exercício excessivo incentivado | Risco de saúde | Apresentar actividade moderada e não premiar excessos |
| Penalização por descanso | Experiência negativa e contrária ao objetivo | Nunca usar overdue, missões ou XP para descanso |
| Migração falhar | Aplicação não inicia corretamente | Não marcar migração concluída e permitir diagnóstico antes de aceitar dados |

---

## 11. Matriz consolidada de restauro

| Versão | Contagem | Stores existentes restauradas | `activities` | `physicalSessions` | Meta física |
|---|---:|---|---|---|---|
| V1 | 8 | Os oito stores originais são restaurados normalmente | Limpa e fica vazia | Limpa e fica vazia | O valor do backup é usado se existir; caso contrário é inserido como 60 |
| V2 | 9 | Os oito stores originais são restaurados normalmente | Actividades restauradas após validação completa | Limpa e fica vazia | O valor do backup é usado se existir; caso contrário é inserido como 60 |
| V3 | 10 | Os oito stores originais são restaurados normalmente | Actividades restauradas após validação completa | Sessões físicas restauradas após validação completa | Valor personalizado preservado quando presente; 60 quando ausente |

Em todas as versões:

- A restauração ocorre numa única transacção IndexedDB.
- Nenhum dado existente é alterado antes da validação e confirmação.
- Cancelamento preserva integralmente todos os dados actuais.
- Falha ou aborto executa rollback integral.
- Não é permitida restauração parcial.
- Não é permitida mistura entre dados antigos e novos.

## 12. Verificação final da consolidação

| Requisito | Resultado |
|---|---|
| Dez stores definidas exactamente | SIM |
| Backup V1 com 8 stores | SIM |
| Backup V2 com 9 stores | SIM |
| Backup V3 com 10 stores | SIM |
| Backup V3 exporta e restaura todas as dez stores | SIM |
| Entidade `PhysicalSession` documentada | SIM |
| Meta física inicial de 60 minutos definida | SIM |
| `physicalDailyGoal` permanece em settings | SIM |
| Relação profile-meta física removida | SIM |
| Quatro categorias existentes | SIM |
| `subjectId` opcional fora da área académica | SIM |
| IndexedDB versão 4 definida | SIM |
| Backup V3 definido | SIM |
| Migração directa da versão 2 para 4 prevista | SIM |
| Ambas as stores criadas no mesmo `onupgradeneeded` | SIM |
| Validações anteriores preservadas | SIM |
| Validação de disciplina usando `backup.data.subjects` | SIM |
| Validação real de datas de calendário | SIM |
| Estados concluído e cancelado excluem vencimento | SIM |
| Actividades sem associação a missões | SIM |
| Sessões físicas sem XP | SIM |
| Dashboard com áreas separadas | SIM |
| Evolução académica e física separada | SIM |
| Focus Mode mantido | SIM |
| Nenhuma funcionalidade aprovada removida | SIM |

## 13. Resultado desta atualização

Este documento consolida a especificação integral da Fase 4, incluindo Planeador Académico, desenvolvimento físico, pessoal e de recuperação, migração IndexedDB, backups V1/V2/V3, validações, interface, plano de implementação e riscos.

Nenhum ficheiro de código foi alterado. Nenhuma funcionalidade foi implementada. Nenhuma migração ou alteração de dados foi executada.

**ACADEMY SYSTEM 2.0 — ESPECIFICAÇÃO FINAL PRONTA PARA APROVAÇÃO.**
