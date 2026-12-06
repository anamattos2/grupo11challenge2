"""Nome de usuária único sem diferenciar maiúsculas e minúsculas (#160).

O modelo ``auth.User`` só garante unicidade para o texto exato. Este índice faz
o banco recusar "Ana" quando "ana" já existe, inclusive em cadastros
simultâneos, que a verificação feita antes de salvar não cobre.
"""
from django.db import migrations

INDICE = "auth_user_username_lower_unico"


def recusar_duplicadas(apps, schema_editor):
    """Falha com mensagem clara se já houver nomes que só diferem na caixa."""
    with schema_editor.connection.cursor() as cursor:
        cursor.execute(
            "SELECT LOWER(username) FROM auth_user GROUP BY LOWER(username) HAVING COUNT(*) > 1"
        )
        repetidos = [linha[0] for linha in cursor.fetchall()]
    if repetidos:
        raise RuntimeError(
            "Há usuárias com nomes que só diferem em maiúsculas e minúsculas "
            f"({len(repetidos)} nome(s)). Renomeie-as antes de aplicar esta migração."
        )


class Migration(migrations.Migration):
    dependencies = [("auth", "0012_alter_user_first_name_max_length")]

    operations = [
        migrations.RunPython(recusar_duplicadas, migrations.RunPython.noop),
        migrations.RunSQL(
            f"CREATE UNIQUE INDEX {INDICE} ON auth_user (LOWER(username))",
            f"DROP INDEX {INDICE}",
        ),
    ]
