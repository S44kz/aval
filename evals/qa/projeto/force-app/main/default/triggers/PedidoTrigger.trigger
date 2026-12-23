trigger PedidoTrigger on Pedido__c (before insert, before update, after insert) {
    if (Trigger.isBefore) {
        PedidoTriggerHandler.preencherDesconto(Trigger.new);
    }
    if (Trigger.isAfter && Trigger.isInsert) {
        PedidoTriggerHandler.atualizarUltimoPedido(Trigger.new);
    }
}
