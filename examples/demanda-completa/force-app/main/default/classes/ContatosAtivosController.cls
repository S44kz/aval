/**
 * Leitura e inativação de contatos no card "Contatos ativos" da página da Conta (LWC contatosAtivos).
 */
public with sharing class ContatosAtivosController {
    private static final String PERMISSAO_INATIVAR = 'Inativar_Contato';
    private static final Integer LIMITE_CONTATOS = 2000;
    // Uma linha a mais que o limite, só para saber se há contatos além dele.
    private static final Integer LIMITE_CONSULTA = LIMITE_CONTATOS + 1;

    /**
     * Devolve os contatos ativos da conta, em ordem de nome, e se o usuário pode inativá-los.
     */
    @AuraEnabled(cacheable=true)
    public static ContatosAtivosResultado getContatosAtivos(Id accountId) {
        if (!ehIdDe(accountId, Account.SObjectType)) {
            throw criarErro(System.Label.ContatosAtivos_ErroLeitura);
        }

        List<Contact> registros;
        try {
            registros = [
                SELECT Id, Name, Title, Email
                FROM Contact
                WHERE AccountId = :accountId AND Ativo__c = TRUE
                WITH USER_MODE
                ORDER BY Name, Id
                LIMIT :LIMITE_CONSULTA
            ];
        } catch (Exception e) {
            registrarFalha('getContatosAtivos', e);
            throw criarErro(System.Label.ContatosAtivos_ErroLeitura);
        }

        return montarResultado(registros);
    }

    /**
     * Desmarca Ativo__c do contato. A permissão é verificada aqui, e não só na tela.
     */
    @AuraEnabled
    public static void inativarContato(Id contactId) {
        if (!podeInativar()) {
            throw criarErro(System.Label.ContatosAtivos_ErroSemPermissao);
        }

        Contact contato = buscarContato(contactId);
        if (contato == null) {
            throw criarErro(System.Label.ContatosAtivos_ErroContatoIndisponivel);
        }
        if (!contato.Ativo__c) {
            return;
        }

        try {
            update as user new Contact(Id = contato.Id, Ativo__c = false);
        } catch (Exception e) {
            registrarFalha('inativarContato', e);
            throw criarErro(System.Label.ContatosAtivos_ErroGravacao);
        }
    }

    private static Boolean podeInativar() {
        return FeatureManagement.checkPermission(PERMISSAO_INATIVAR) &&
            Schema.SObjectType.Contact.isUpdateable() &&
            Schema.SObjectType.Contact.fields.Ativo__c.isUpdateable();
    }

    // Null quando o id é inválido ou o contato não existe para o usuário: quem chama não distingue os casos.
    private static Contact buscarContato(Id contactId) {
        if (!ehIdDe(contactId, Contact.SObjectType)) {
            return null;
        }
        try {
            List<Contact> encontrados = [
                SELECT Id, Ativo__c
                FROM Contact
                WHERE Id = :contactId
                WITH USER_MODE
                LIMIT 1
            ];
            return encontrados.isEmpty() ? null : encontrados[0];
        } catch (QueryException e) {
            registrarFalha('buscarContato', e);
            return null;
        }
    }

    private static Boolean ehIdDe(Id registroId, Schema.SObjectType tipo) {
        if (registroId == null) {
            return false;
        }
        try {
            return registroId.getSObjectType() == tipo;
        } catch (SObjectException e) {
            // Prefixo que não corresponde a nenhum objeto da org.
            return false;
        }
    }

    private static ContatosAtivosResultado montarResultado(List<Contact> registros) {
        ContatosAtivosResultado resultado = new ContatosAtivosResultado();
        resultado.contatos = new List<ContatoItem>();
        resultado.podeInativar = podeInativar();
        resultado.limiteExcedido = registros.size() > LIMITE_CONTATOS;

        Integer total = Math.min(registros.size(), LIMITE_CONTATOS);
        for (Integer i = 0; i < total; i++) {
            resultado.contatos.add(new ContatoItem(registros[i]));
        }
        return resultado;
    }

    private static AuraHandledException criarErro(String mensagem) {
        AuraHandledException erro = new AuraHandledException(mensagem);
        // Sem setMessage, getMessage() devolve "Script-thrown exception" no Apex.
        erro.setMessage(mensagem);
        return erro;
    }

    // Registra tipo, status e nomes de campos. A mensagem original fica de fora: pode trazer dados do contato.
    private static void registrarFalha(String origem, Exception e) {
        String detalhe = '';
        if (e instanceof QueryException) {
            detalhe = ', campos inacessíveis: ' + ((QueryException) e).getInaccessibleFields();
        } else if (e instanceof DmlException) {
            DmlException erroDml = (DmlException) e;
            if (erroDml.getNumDml() > 0) {
                detalhe = ', status: ' + erroDml.getDmlType(0) + ', campos: ' + erroDml.getDmlFieldNames(0);
            }
        }
        System.debug(LoggingLevel.ERROR, 'ContatosAtivosController.' + origem + ': ' + e.getTypeName() + detalhe);
    }

    public class ContatosAtivosResultado {
        @AuraEnabled
        public List<ContatoItem> contatos;
        @AuraEnabled
        public Boolean podeInativar;
        @AuraEnabled
        public Boolean limiteExcedido;
    }

    public class ContatoItem {
        @AuraEnabled
        public Id id;
        @AuraEnabled
        public String nome;
        @AuraEnabled
        public String cargo;
        @AuraEnabled
        public String email;

        public ContatoItem(Contact contato) {
            this.id = contato.Id;
            this.nome = contato.Name;
            this.cargo = contato.Title;
            this.email = contato.Email;
        }
    }
}
