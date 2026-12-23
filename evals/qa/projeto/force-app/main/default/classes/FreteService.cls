public with sharing class FreteService {

    private static final String ENDPOINT = 'https://api.transportadora.example.com/v1/cotacao';
    private static final String TOKEN = 'tk_ficticio_9f2c71ab';

    public static void cotar(Id pedidoId) {
        Pedido__c pedido = new Pedido__c(Id = pedidoId, StatusFrete__c = 'Cotando');
        update pedido;

        HttpRequest req = new HttpRequest();
        req.setEndpoint(ENDPOINT);
        req.setMethod('POST');
        req.setHeader('Authorization', 'Bearer ' + TOKEN);
        req.setHeader('Content-Type', 'application/json');
        req.setBody(JSON.serialize(new Map<String, Object>{ 'pedido' => pedidoId }));

        try {
            HttpResponse res = new Http().send(req);
            Map<String, Object> corpo = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
            pedido.ValorFrete__c = (Decimal) corpo.get('valor');
            pedido.StatusFrete__c = 'Cotado';
            update pedido;
        } catch (Exception e) {
        }
    }
}
