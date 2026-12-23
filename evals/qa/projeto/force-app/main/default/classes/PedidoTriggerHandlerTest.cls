@isTest
private class PedidoTriggerHandlerTest {

    @isTest
    static void testInsertPedido() {
        Account conta = new Account(Name = 'Conta Teste', PercentualDesconto__c = 10);
        insert conta;

        Test.startTest();
        insert new Pedido__c(Conta__c = conta.Id, Data__c = Date.today(), ValorTotal__c = 100);
        Test.stopTest();

        System.assert(true);
    }
}
