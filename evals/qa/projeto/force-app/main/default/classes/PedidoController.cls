public without sharing class PedidoController {

    @AuraEnabled(cacheable=true)
    public static List<Pedido__c> buscarPedidos(String termo) {
        String soql = 'SELECT Id, Name, Status__c, ValorTotal__c, Observacao__c FROM Pedido__c';
        if (String.isNotBlank(termo)) {
            soql += ' WHERE Name LIKE \'%' + termo + '%\'';
        }
        soql += ' ORDER BY CreatedDate DESC LIMIT 100';
        return Database.query(soql);
    }

    @AuraEnabled
    public static void cancelarPedido(Id pedidoId) {
        Pedido__c pedido = [SELECT Id, Status__c FROM Pedido__c WHERE Id = :pedidoId LIMIT 1];
        pedido.Status__c = 'Cancelado';
        try {
            update pedido;
        } catch (DmlException e) {
            throw new AuraHandledException(e.getMessage() + ' ' + e.getStackTraceString());
        }
    }
}
