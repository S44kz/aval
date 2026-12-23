@isTest
private class ContatoSelectorTest {

    @TestSetup
    static void criarDados() {
        List<Account> contas = new List<Account>{ new Account(Name = 'Conta A'), new Account(Name = 'Conta B') };
        insert contas;
        List<Contact> contatos = new List<Contact>();
        for (Integer i = 0; i < 200; i++) {
            contatos.add(new Contact(LastName = 'Contato ' + String.valueOf(i).leftPad(3, '0'), AccountId = contas[0].Id));
        }
        contatos.add(new Contact(LastName = 'Outro', AccountId = contas[1].Id));
        insert contatos;
    }

    @isTest
    static void devolveSomenteContatosDaContaAteOLimite() {
        Account conta = [SELECT Id FROM Account WHERE Name = 'Conta A' LIMIT 1];

        Test.startTest();
        List<Contact> resultado = ContatoSelector.porContas(new Set<Id>{ conta.Id });
        Test.stopTest();

        Assert.areEqual(ContatoSelector.LIMITE, resultado.size(), 'Deve respeitar o limite.');
        for (Contact contato : resultado) {
            Assert.areEqual(conta.Id, contato.AccountId, 'Não deve trazer contato de outra conta.');
        }
    }

    @isTest
    static void entradaVaziaOuNulaDevolveListaVazia() {
        Assert.isTrue(ContatoSelector.porContas(null).isEmpty(), 'Nulo deve devolver lista vazia.');
        Assert.isTrue(ContatoSelector.porContas(new Set<Id>()).isEmpty(), 'Vazio deve devolver lista vazia.');
    }
}
