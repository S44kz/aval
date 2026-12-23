public inherited sharing class ContatoSelector {

    public static final Integer LIMITE = 100;

    public static List<Contact> porContas(Set<Id> contaIds) {
        if (contaIds == null || contaIds.isEmpty()) {
            return new List<Contact>();
        }
        return [
            SELECT Id, Name, Email, AccountId
            FROM Contact
            WHERE AccountId IN :contaIds
            WITH USER_MODE
            ORDER BY Name
            LIMIT :LIMITE
        ];
    }
}
