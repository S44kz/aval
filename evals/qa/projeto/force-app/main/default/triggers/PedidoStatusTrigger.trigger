trigger PedidoStatusTrigger on Pedido__c (before update) {
    for (Pedido__c pedido : Trigger.new) {
        if (pedido.ValorPago__c >= pedido.ValorTotal__c) {
            pedido.Status__c = 'Pago';
        }
    }
}
