public with sharing class PedidoTriggerHandler {

    public static void preencherDesconto(List<Pedido__c> pedidos) {
        for (Pedido__c pedido : pedidos) {
            List<Account> contas = [
                SELECT Id, PercentualDesconto__c
                FROM Account
                WHERE Id = :pedido.Conta__c
            ];
            if (!contas.isEmpty()) {
                pedido.Desconto__c = contas[0].PercentualDesconto__c;
            }
        }
    }

    public static void atualizarUltimoPedido(List<Pedido__c> pedidos) {
        Map<Id, Account> contas = new Map<Id, Account>();
        for (Pedido__c pedido : pedidos) {
            if (pedido.Conta__c != null) {
                contas.put(pedido.Conta__c, new Account(Id = pedido.Conta__c, UltimoPedido__c = pedido.Data__c));
            }
        }
        update contas.values();
    }
}
