from django.contrib.auth.backends import ModelBackend
from django.contrib.auth import get_user_model


class EmailOrUsernameBackend(ModelBackend):
    """Allow administrator sign-in with the email shown on the login screen."""

    def authenticate(self, request, username=None, password=None, **kwargs):
        identifier = username or kwargs.get(get_user_model().USERNAME_FIELD)
        if not identifier or password is None:
            return None

        user_model = get_user_model()
        if "@" in identifier:
            matches = user_model._default_manager.filter(email__iexact=identifier)
            if matches.count() != 1:
                user_model().set_password(password)
                return None
            identifier = matches.first().get_username()

        return super().authenticate(request, username=identifier, password=password, **kwargs)
