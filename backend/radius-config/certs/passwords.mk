PASSWORD_SERVER ?= $(error Set PASSWORD_SERVER in the environment for certificate generation)
PASSWORD_INNER ?= $(error Set PASSWORD_INNER in the environment for certificate generation)
PASSWORD_CA ?= $(error Set PASSWORD_CA in the environment for certificate generation)
PASSWORD_CLIENT ?= $(error Set PASSWORD_CLIENT in the environment for certificate generation)
USER_NAME	= 'user@example.org'
CA_DEFAULT_DAYS  = '60'
