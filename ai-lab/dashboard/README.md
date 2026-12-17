# MEDLINK AI Lab Dashboard

Painel visual estático para acompanhar a fundação experimental do MEDLINK Brain. Não altera a aplicação Android, a base de dados MEDLINK de produção ou qualquer recurso da KONECTA.

## Abrir localmente

A partir da raiz do repositório:

```bash
cd ai-lab/dashboard
python -m http.server 8000
```

Abra `http://localhost:8000` no navegador.

## Limites desta versão

- O chat é apenas uma demonstração de interface e não chama o modelo.
- O painel mostra a configuração versionada em `../configs/brain-v0.1.json`.
- Estado de treino, métricas e checkpoints são apresentados como inexistentes porque ainda não há execução real/corpus aprovado.
- Não é um dispositivo médico, não fornece aconselhamento clínico e não deve receber dados pessoais ou de saúde.

Para ligar o painel ao motor real será necessário implementar uma API local/servidor com autenticação, validação de entradas, gestão segura de checkpoints e registo de execuções. Essa ligação não faz parte desta versão estática.
