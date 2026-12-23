/**
 * Os testes criam a conta e os contatos com o próprio usuário do teste, para não depender do OWD.
 * A exceção é o teste de contato oculto por sharing.
 * O perfil base não edita Contact nem lê Ativo__c:os acessos a objetos e campos vêm de permission sets criados aqui.
 */
@isTest
private class ContatosAtivosControllerTest {
    private static final String GERENCIADOR = 'CA Teste Gerenciador';
    private static final String GERENCIADOR_SEM_EDICAO = 'CA Teste Gerenciador Sem Edicao';
    private static final String VISUALIZADOR = 'CA Teste Visualizador';
    private static final String SEM_ACESSO = 'CA Teste Sem Acesso';
    // Prefixo que não corresponde a Account nem a Contact.
    private static final Id ID_DESCONHECIDO = '000000000000000AAA';
    private static final List<String> PAYLOADS = new List<String>{
        '\' OR Name != \'',
        'x\' OR \'1\'=\'1',
        '\\\' OR \\\'1\\\'=\\\'1',
        '%',
        '_',
        'abc%\' LIMIT 1 --',
        '\'; DROP TABLE relatorio; --',
        '" OR ""="',
        '’',
        '\\',
        '\r\n',
        'a'.repeat(300),
        '',
        '   '
    };

    @testSetup
    static void prepararUsuarios() {
        Map<String, Id> entregues = new Map<String, Id>();
        for (PermissionSet ps : [
            SELECT Id, Name
            FROM PermissionSet
            WHERE Name IN ('Gerenciar_Contatos_Ativos', 'Visualizar_Contatos_Ativos')
        ]) {
            entregues.put(ps.Name, ps.Id);
        }
        Id gerenciar = entregues.get('Gerenciar_Contatos_Ativos');
        Id visualizar = entregues.get('Visualizar_Contatos_Ativos');
        Id leitura = criarPermissionSet('CA_Teste_Leitura', false, new Set<String>{ 'AccountId', 'Title', 'Email' });
        Id edicao = criarPermissionSet('CA_Teste_Edicao', true, new Set<String>());

        Id perfilId = buscarPerfilRestrito();
        Map<String, List<Id>> acessosPorUsuario = new Map<String, List<Id>>{
            GERENCIADOR => new List<Id>{ leitura, edicao, gerenciar },
            GERENCIADOR_SEM_EDICAO => new List<Id>{ leitura, gerenciar },
            VISUALIZADOR => new List<Id>{ leitura, edicao, visualizar },
            SEM_ACESSO => new List<Id>{ leitura }
        };

        List<User> usuarios = new List<User>();
        for (String nome : acessosPorUsuario.keySet()) {
            usuarios.add(novoUsuario(nome, perfilId, usuarios.size()));
        }
        insert usuarios;

        List<PermissionSetAssignment> atribuicoes = new List<PermissionSetAssignment>();
        for (User usuario : usuarios) {
            for (Id permissionSetId : acessosPorUsuario.get(usuario.LastName)) {
                atribuicoes.add(
                    new PermissionSetAssignment(AssigneeId = usuario.Id, PermissionSetId = permissionSetId)
                );
            }
        }
        insert atribuicoes;
    }

    // ---------- Campo e leitura ----------

    @isTest
    static void contatoNovoFicaAtivoPorPadrao() {
        System.runAs(buscarUsuario(GERENCIADOR)) {
            Contact contato = novoContato(criarConta('Conta A'), 'Ana', 'Almeida');
            inserirContatos(new List<Contact>{ contato });

            Assert.isTrue(estaAtivo(contato.Id), 'Contato criado sem informar Ativo__c deve ficar ativo.');
        }
    }

    @isTest
    static void leituraTrazSoContatosAtivosDaConta() {
        System.runAs(buscarUsuario(VISUALIZADOR)) {
            Id contaId = criarConta('Conta A');
            Contact ativo = novoContato(contaId, 'Ana', 'Almeida');
            Contact inativo = novoContato(contaId, 'Bruno', 'Barbosa');
            inativo.Ativo__c = false;
            Contact deOutraConta = novoContato(criarConta('Conta B'), 'Carla', 'Castro');
            inserirContatos(new List<Contact>{ ativo, inativo, deOutraConta });

            Test.startTest();
            ContatosAtivosController.ContatosAtivosResultado resultado = ContatosAtivosController.getContatosAtivos(
                contaId
            );
            Test.stopTest();

            Assert.areEqual(1, resultado.contatos.size(), 'Só o contato ativo da conta deve vir.');
            Assert.areEqual(ativo.Id, resultado.contatos[0].id, 'O contato devolvido deve ser o ativo da conta.');
            Assert.isFalse(resultado.limiteExcedido, 'O limite não foi excedido.');
        }
    }

    @isTest
    static void leituraVemEmOrdemDeNomeComCargoEEmail() {
        System.runAs(buscarUsuario(VISUALIZADOR)) {
            Id contaId = criarConta('Conta A');
            // Nome e sobrenome seguem a mesma sequência, qualquer que seja o critério do ORDER BY Name.
            Contact terceiro = novoContato(contaId, 'Carla', 'Castro');
            Contact primeiro = novoContato(contaId, 'Ana', 'Almeida');
            primeiro.Title = 'Diretora';
            primeiro.Email = 'ana.almeida@example.com';
            Contact segundo = novoContato(contaId, 'Bruno', 'Barbosa');
            inserirContatos(new List<Contact>{ terceiro, primeiro, segundo });
            String nomeGravado = [SELECT Name FROM Contact WHERE Id = :primeiro.Id].Name;

            Test.startTest();
            List<ContatosAtivosController.ContatoItem> itens = ContatosAtivosController.getContatosAtivos(contaId)
                .contatos;
            Test.stopTest();

            Assert.areEqual(3, itens.size(), 'Os três contatos devem vir.');
            Assert.areEqual(primeiro.Id, itens[0].id, 'Ana deve ser a primeira.');
            Assert.areEqual(segundo.Id, itens[1].id, 'Bruno deve ser o segundo.');
            Assert.areEqual(terceiro.Id, itens[2].id, 'Carla deve ser a terceira.');
            Assert.areEqual(nomeGravado, itens[0].nome, 'O nome deve ser o do contato.');
            Assert.areEqual('Diretora', itens[0].cargo, 'O cargo deve ser o do contato.');
            Assert.areEqual('ana.almeida@example.com', itens[0].email, 'O e-mail deve ser o do contato.');
            Assert.isNull(itens[1].cargo, 'Cargo vazio deve vir nulo, sem erro.');
            Assert.isNull(itens[1].email, 'E-mail vazio deve vir nulo, sem erro.');
        }
    }

    @isTest
    static void contaSemContatosAtivosDevolveListaVazia() {
        System.runAs(buscarUsuario(VISUALIZADOR)) {
            Id contaId = criarConta('Conta A');

            Test.startTest();
            ContatosAtivosController.ContatosAtivosResultado resultado = ContatosAtivosController.getContatosAtivos(
                contaId
            );
            Test.stopTest();

            Assert.isNotNull(resultado.contatos, 'A lista nunca deve ser nula.');
            Assert.isTrue(resultado.contatos.isEmpty(), 'A lista deve vir vazia.');
            Assert.isFalse(resultado.limiteExcedido, 'O limite não foi excedido.');
        }
    }

    @isTest
    static void leituraDevolveTodosOs2000Contatos() {
        System.runAs(buscarUsuario(VISUALIZADOR)) {
            Id contaId = criarConta('Conta A');
            List<Contact> contatos = criarContatosEmVolume(contaId, 2000);

            Test.startTest();
            ContatosAtivosController.ContatosAtivosResultado resultado = ContatosAtivosController.getContatosAtivos(
                contaId
            );
            Integer consultas = Limits.getQueries();
            Test.stopTest();

            Assert.areEqual(2000, resultado.contatos.size(), 'Todos os contatos devem vir.');
            Assert.areEqual(contatos[0].Id, resultado.contatos[0].id, 'O primeiro da ordem deve vir no início.');
            Assert.areEqual(contatos[1999].Id, resultado.contatos[1999].id, 'O último da ordem deve vir no fim.');
            Assert.isFalse(resultado.limiteExcedido, '2.000 contatos ainda estão dentro do limite.');
            Assert.areEqual(1, consultas, 'A leitura deve usar uma única consulta.');
        }
    }

    @isTest
    static void leituraAvisaQuandoHa2001Contatos() {
        System.runAs(buscarUsuario(VISUALIZADOR)) {
            Id contaId = criarConta('Conta A');
            List<Contact> contatos = criarContatosEmVolume(contaId, 2001);

            Test.startTest();
            ContatosAtivosController.ContatosAtivosResultado resultado = ContatosAtivosController.getContatosAtivos(
                contaId
            );
            Test.stopTest();

            Assert.areEqual(2000, resultado.contatos.size(), 'A lista deve parar em 2.000.');
            Assert.areEqual(contatos[1999].Id, resultado.contatos[1999].id, 'Só o último da ordem deve ficar de fora.');
            Assert.isTrue(resultado.limiteExcedido, 'O resultado deve avisar que há mais contatos.');
        }
    }

    @isTest
    static void leituraRecusaIdQueNaoEDeConta() {
        System.runAs(buscarUsuario(VISUALIZADOR)) {
            Contact contato = novoContato(criarConta('Conta A'), 'Ana', 'Almeida');
            inserirContatos(new List<Contact>{ contato });
            String esperada = System.Label.ContatosAtivos_ErroLeitura;

            Test.startTest();
            Assert.areEqual(esperada, erroAoLer(null), 'Id nulo deve ser recusado.');
            Assert.areEqual(esperada, erroAoLer(contato.Id), 'Id de outro objeto deve ser recusado.');
            Assert.areEqual(esperada, erroAoLer(ID_DESCONHECIDO), 'Id de prefixo desconhecido deve ser recusado.');
            Test.stopTest();
        }
    }

    @isTest
    static void leituraFalhaParaUsuarioSemAcessoAoCampo() {
        System.runAs(buscarUsuario(SEM_ACESSO)) {
            Id contaId = criarConta('Conta A');

            Test.startTest();
            String mensagem = erroAoLer(contaId);
            Test.stopTest();

            Assert.areEqual(
                System.Label.ContatosAtivos_ErroLeitura,
                mensagem,
                'Sem leitura de Ativo__c, o usuário deve receber a mensagem de leitura.'
            );
        }
    }

    // ---------- Permissão e inativação ----------

    @isTest
    static void gerenciadorInativaContato() {
        System.runAs(buscarUsuario(GERENCIADOR)) {
            Id contaId = criarConta('Conta A');
            Contact alvo = novoContato(contaId, 'Ana', 'Almeida');
            alvo.Title = 'Diretora';
            Contact outro = novoContato(contaId, 'Bruno', 'Barbosa');
            inserirContatos(new List<Contact>{ alvo, outro });
            Assert.isTrue(
                ContatosAtivosController.getContatosAtivos(contaId).podeInativar,
                'Quem tem Gerenciar_Contatos_Ativos e edição em Contact deve poder inativar.'
            );

            Test.startTest();
            ContatosAtivosController.inativarContato(alvo.Id);
            Test.stopTest();

            Assert.isFalse(estaAtivo(alvo.Id), 'O contato deve ficar inativo.');
            Assert.isTrue(estaAtivo(outro.Id), 'O outro contato não deve mudar.');
            Assert.areEqual(
                'Diretora',
                [SELECT Title FROM Contact WHERE Id = :alvo.Id].Title,
                'Os demais campos não devem mudar.'
            );
            List<ContatosAtivosController.ContatoItem> restantes = ContatosAtivosController.getContatosAtivos(contaId)
                .contatos;
            Assert.areEqual(1, restantes.size(), 'O contato inativado deve sair da lista.');
            Assert.areEqual(outro.Id, restantes[0].id, 'O outro contato deve continuar na lista.');
        }
    }

    @isTest
    static void visualizadorVeAListaMasNaoInativa() {
        System.runAs(buscarUsuario(VISUALIZADOR)) {
            Id contaId = criarConta('Conta A');
            Contact contato = novoContato(contaId, 'Ana', 'Almeida');
            inserirContatos(new List<Contact>{ contato });

            Test.startTest();
            ContatosAtivosController.ContatosAtivosResultado resultado = ContatosAtivosController.getContatosAtivos(
                contaId
            );
            Integer consultasAntes = Limits.getQueries();
            String mensagem = erroAoInativar(contato.Id);
            Integer consultasDaRecusa = Limits.getQueries() - consultasAntes;
            Test.stopTest();

            Assert.areEqual(1, resultado.contatos.size(), 'O visualizador deve ver a lista.');
            Assert.isFalse(resultado.podeInativar, 'O visualizador não deve ver o botão.');
            Assert.areEqual(
                System.Label.ContatosAtivos_ErroSemPermissao,
                mensagem,
                'O servidor deve recusar a chamada direta.'
            );
            Assert.areEqual(0, consultasDaRecusa, 'A recusa deve vir antes de qualquer consulta.');
            Assert.isTrue(estaAtivo(contato.Id), 'O contato não deve mudar.');
        }
    }

    @isTest
    static void editarOCampoSemCustomPermissionNaoAutoriza() {
        User visualizador = buscarUsuario(VISUALIZADOR);
        // Simula um usuário cuja edição de Ativo__c veio de outra origem, como o perfil.
        System.runAs(new User(Id = UserInfo.getUserId())) {
            Id edicaoDoCampo = criarPermissionSet('CA_Teste_Edicao_Campo', true, new Set<String>{ 'Ativo__c' });
            insert new PermissionSetAssignment(AssigneeId = visualizador.Id, PermissionSetId = edicaoDoCampo);
        }

        System.runAs(visualizador) {
            Id contaId = criarConta('Conta A');
            Contact contato = novoContato(contaId, 'Ana', 'Almeida');
            inserirContatos(new List<Contact>{ contato });
            Assert.isTrue(
                Schema.SObjectType.Contact.fields.Ativo__c.isUpdateable(),
                'Pré-condição: o usuário deve poder editar o campo.'
            );

            Test.startTest();
            Boolean podeInativar = ContatosAtivosController.getContatosAtivos(contaId).podeInativar;
            String mensagem = erroAoInativar(contato.Id);
            Test.stopTest();

            Assert.isFalse(podeInativar, 'Editar o campo não basta para ver o botão.');
            Assert.areEqual(
                System.Label.ContatosAtivos_ErroSemPermissao,
                mensagem,
                'Editar o campo não basta para inativar pelo card.'
            );
            Assert.isTrue(estaAtivo(contato.Id), 'O contato não deve mudar.');
        }
    }

    @isTest
    static void gerenciadorSemEdicaoEmContactNaoInativa() {
        System.runAs(buscarUsuario(GERENCIADOR_SEM_EDICAO)) {
            Id contaId = criarConta('Conta A');
            Contact contato = novoContato(contaId, 'Ana', 'Almeida');
            inserirContatos(new List<Contact>{ contato });
            Assert.isTrue(
                FeatureManagement.checkPermission('Inativar_Contato'),
                'Pré-condição: o usuário deve ter a custom permission.'
            );

            Test.startTest();
            Boolean podeInativar = ContatosAtivosController.getContatosAtivos(contaId).podeInativar;
            String mensagem = erroAoInativar(contato.Id);
            Test.stopTest();

            Assert.isFalse(podeInativar, 'Sem edição em Contact, o botão não deve aparecer.');
            Assert.areEqual(
                System.Label.ContatosAtivos_ErroSemPermissao,
                mensagem,
                'Sem edição em Contact, o servidor deve recusar.'
            );
            Assert.isTrue(estaAtivo(contato.Id), 'O contato não deve mudar.');
        }
    }

    @isTest
    static void inativacaoRecusaContatoIndisponivel() {
        System.runAs(buscarUsuario(GERENCIADOR)) {
            Id contaId = criarConta('Conta A');
            Contact excluido = novoContato(contaId, 'Ana', 'Almeida');
            inserirContatos(new List<Contact>{ excluido });
            delete excluido;
            String esperada = System.Label.ContatosAtivos_ErroContatoIndisponivel;

            Test.startTest();
            Assert.areEqual(esperada, erroAoInativar(null), 'Id nulo deve ser recusado.');
            Assert.areEqual(esperada, erroAoInativar(contaId), 'Id de outro objeto deve ser recusado.');
            Assert.areEqual(esperada, erroAoInativar(ID_DESCONHECIDO), 'Prefixo desconhecido deve ser recusado.');
            Assert.areEqual(esperada, erroAoInativar(excluido.Id), 'Contato excluído deve ser recusado.');
            Test.stopTest();
        }
    }

    @isTest
    static void contatoJaInativoTerminaSemGravar() {
        System.runAs(buscarUsuario(GERENCIADOR)) {
            Contact contato = novoContato(criarConta('Conta A'), 'Ana', 'Almeida');
            contato.Ativo__c = false;
            inserirContatos(new List<Contact>{ contato });

            Test.startTest();
            Integer gravacoesAntes = Limits.getDmlStatements();
            String mensagem = erroAoInativar(contato.Id);
            Integer gravacoes = Limits.getDmlStatements() - gravacoesAntes;
            Test.stopTest();

            Assert.isNull(mensagem, 'Contato já inativo não deve gerar erro.');
            Assert.areEqual(0, gravacoes, 'Contato já inativo não deve gerar gravação.');
            Assert.isFalse(estaAtivo(contato.Id), 'O contato deve continuar inativo.');
        }
    }

    @isTest
    static void inativacaoRecusaContatoOcultoPorSharing() {
        User gerenciador = buscarUsuario(GERENCIADOR);
        // Contato sem conta é privado, qualquer que seja o OWD: só o proprietário e administradores o veem.
        Contact oculto = new Contact(LastName = 'Oculto');
        inserirContatos(new List<Contact>{ oculto });

        System.runAs(gerenciador) {
            UserRecordAccess acesso = [
                SELECT RecordId, HasReadAccess
                FROM UserRecordAccess
                WHERE UserId = :gerenciador.Id AND RecordId = :oculto.Id
            ];
            Assert.isFalse(acesso.HasReadAccess, 'Pré-condição: o usuário não deve ver o contato.');

            Test.startTest();
            String mensagem = erroAoInativar(oculto.Id);
            Test.stopTest();

            Assert.areEqual(
                System.Label.ContatosAtivos_ErroContatoIndisponivel,
                mensagem,
                'Contato que o usuário não vê deve ser recusado como indisponível.'
            );
        }
        Assert.isTrue(estaAtivo(oculto.Id), 'O contato não deve mudar.');
    }

    // ---------- Injection ----------

    @isTest
    static void leituraNaoAceitaPayloadDeInjection() {
        System.runAs(buscarUsuario(VISUALIZADOR)) {
            for (String payload : PAYLOADS) {
                Boolean recusado;
                try {
                    recusado = erroAoLer((Id) payload) == System.Label.ContatosAtivos_ErroLeitura;
                } catch (StringException e) {
                    // A plataforma não converte o texto em Id.
                    recusado = true;
                }
                Assert.isTrue(recusado, 'Payload aceito na leitura: ' + payload);
            }
        }
    }

    @isTest
    static void inativacaoNaoAceitaPayloadDeInjection() {
        System.runAs(buscarUsuario(GERENCIADOR)) {
            Contact controle = novoContato(criarConta('Conta A'), 'Ana', 'Almeida');
            inserirContatos(new List<Contact>{ controle });

            for (String payload : PAYLOADS) {
                Boolean recusado;
                try {
                    recusado =
                        erroAoInativar((Id) payload) == System.Label.ContatosAtivos_ErroContatoIndisponivel;
                } catch (StringException e) {
                    // A plataforma não converte o texto em Id.
                    recusado = true;
                }
                Assert.isTrue(recusado, 'Payload aceito na inativação: ' + payload);
            }

            Assert.isTrue(estaAtivo(controle.Id), 'O contato de controle não deve mudar.');
        }
    }

    @isTest
    static void nomeComPayloadFazRoundTrip() {
        System.runAs(buscarUsuario(VISUALIZADOR)) {
            Id contaId = criarConta('Conta A');
            List<Contact> contatos = new List<Contact>();
            for (String nome : new List<String>{ 'x\' OR \'1\'=\'1', '" OR ""="', '’', '\\', '%' }) {
                contatos.add(new Contact(AccountId = contaId, LastName = nome));
            }
            inserirContatos(contatos);

            Test.startTest();
            String corpo = JSON.serialize(ContatosAtivosController.getContatosAtivos(contaId));
            Test.stopTest();

            Map<String, Object> resultado = (Map<String, Object>) JSON.deserializeUntyped(corpo);
            Map<String, String> nomesPorId = new Map<String, String>();
            for (Object item : (List<Object>) resultado.get('contatos')) {
                Map<String, Object> contato = (Map<String, Object>) item;
                nomesPorId.put((String) contato.get('id'), (String) contato.get('nome'));
            }
            Assert.areEqual(contatos.size(), nomesPorId.size(), 'Todos os contatos devem vir.');
            for (Contact contato : contatos) {
                Assert.areEqual(
                    contato.LastName,
                    nomesPorId.get(String.valueOf(contato.Id)),
                    'O nome deve voltar igual ao gravado.'
                );
            }
        }
    }

    // ---------- Chamadas que podem falhar: devolvem a mensagem do erro, ou null se não houver ----------

    private static String erroAoLer(Id accountId) {
        try {
            ContatosAtivosController.getContatosAtivos(accountId);
            return null;
        } catch (AuraHandledException e) {
            return e.getMessage();
        }
    }

    private static String erroAoInativar(Id contactId) {
        try {
            ContatosAtivosController.inativarContato(contactId);
            return null;
        } catch (AuraHandledException e) {
            return e.getMessage();
        }
    }

    // ---------- Dados ----------

    private static Id criarConta(String nome) {
        Account conta = new Account(Name = nome);
        Database.insert(conta, opcoesDeInsercao());
        return conta.Id;
    }

    private static Contact novoContato(Id contaId, String nome, String sobrenome) {
        return new Contact(AccountId = contaId, FirstName = nome, LastName = sobrenome);
    }

    private static List<Contact> criarContatosEmVolume(Id contaId, Integer quantidade) {
        List<Contact> contatos = new List<Contact>();
        for (Integer i = 0; i < quantidade; i++) {
            contatos.add(new Contact(AccountId = contaId, LastName = 'Contato ' + String.valueOf(i).leftPad(4, '0')));
        }
        inserirContatos(contatos);
        return contatos;
    }

    private static void inserirContatos(List<Contact> contatos) {
        Database.insert(contatos, opcoesDeInsercao());
    }

    // Regras de duplicidade com alerta, ativas na org, não devem derrubar a criação dos dados.
    private static Database.DMLOptions opcoesDeInsercao() {
        Database.DMLOptions opcoes = new Database.DMLOptions();
        opcoes.optAllOrNone = true;
        opcoes.DuplicateRuleHeader.allowSave = true;
        return opcoes;
    }

    private static Boolean estaAtivo(Id contatoId) {
        return [SELECT Ativo__c FROM Contact WHERE Id = :contatoId].Ativo__c;
    }

    // ---------- Usuários e acessos ----------

    private static User buscarUsuario(String sobrenome) {
        return [SELECT Id FROM User WHERE LastName = :sobrenome AND CompanyName = 'CA Teste' LIMIT 1];
    }

    private static User novoUsuario(String sobrenome, Id perfilId, Integer indice) {
        String sufixoUnico = UserInfo.getOrganizationId() + System.now().getTime();
        return new User(
            LastName = sobrenome,
            CompanyName = 'CA Teste',
            Alias = 'cateste' + indice,
            Username = 'ca.teste.' + indice + '.' + sufixoUnico + '@example.com',
            Email = 'ca.teste.' + indice + '@example.com',
            ProfileId = perfilId,
            EmailEncodingKey = 'UTF-8',
            LanguageLocaleKey = 'en_US',
            LocaleSidKey = 'en_US',
            TimeZoneSidKey = 'America/Sao_Paulo'
        );
    }

    // Procura pelo acesso, e não pelo nome do perfil, que muda conforme o idioma da org.
    private static Id buscarPerfilRestrito() {
        Set<Id> perfisExcluidos = new Set<Id>();
        for (ObjectPermissions acesso : [
            SELECT Parent.ProfileId
            FROM ObjectPermissions
            WHERE SobjectType = 'Contact' AND PermissionsEdit = TRUE AND Parent.IsOwnedByProfile = TRUE
        ]) {
            perfisExcluidos.add(acesso.Parent.ProfileId);
        }
        for (FieldPermissions acesso : [
            SELECT Parent.ProfileId
            FROM FieldPermissions
            WHERE
                SobjectType = 'Contact'
                AND Field = 'Contact.Ativo__c'
                AND PermissionsRead = TRUE
                AND Parent.IsOwnedByProfile = TRUE
        ]) {
            perfisExcluidos.add(acesso.Parent.ProfileId);
        }

        List<PermissionSet> candidatos = [
            SELECT ProfileId
            FROM PermissionSet
            WHERE
                IsOwnedByProfile = TRUE
                AND ProfileId NOT IN :perfisExcluidos
                AND PermissionsModifyAllData = FALSE
                AND PermissionsViewAllData = FALSE
                AND Profile.UserLicense.LicenseDefinitionKey = 'SFDC'
            ORDER BY Profile.Name
            LIMIT 1
        ];
        Assert.isFalse(
            candidatos.isEmpty(),
            'A org precisa de um perfil da licença Salesforce sem edição em Contact e sem leitura de Ativo__c.'
        );
        return candidatos[0].ProfileId;
    }

    /**
     * Permission set com leitura de Account e Contact. Com podeEditar, inclui a edição dos objetos e dos campos.
     */
    private static Id criarPermissionSet(String nome, Boolean podeEditar, Set<String> camposDeContact) {
        PermissionSet ps = new PermissionSet(Name = nome, Label = nome);
        insert ps;

        // Account antes de Contact: o acesso a Contact depende do acesso a Account.
        for (String objeto : new List<String>{ 'Account', 'Contact' }) {
            insert new ObjectPermissions(
                ParentId = ps.Id,
                SobjectType = objeto,
                PermissionsRead = true,
                PermissionsEdit = podeEditar
            );
        }

        Map<String, Schema.SObjectField> campos = Schema.SObjectType.Contact.fields.getMap();
        List<FieldPermissions> acessos = new List<FieldPermissions>();
        for (String campo : camposDeContact) {
            if (campos.get(campo).getDescribe().isPermissionable()) {
                acessos.add(
                    new FieldPermissions(
                        ParentId = ps.Id,
                        SobjectType = 'Contact',
                        Field = 'Contact.' + campo,
                        PermissionsRead = true,
                        PermissionsEdit = podeEditar
                    )
                );
            }
        }
        insert acessos;
        return ps.Id;
    }
}
