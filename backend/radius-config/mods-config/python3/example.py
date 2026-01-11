#! /usr/bin/env python3
#
# Python module example file
# Miguel A.L. Paraz <mparaz@mparaz.com>
#
# $Id: bb2d99775ade0a78f7390bfb352904568c0139e4 $

import radiusd

# Check post_auth for the most complete example using different
# input and output formats

def instantiate(p):
  pass
  # return 0 for success or -1 for failure


def authorize(p):
  radiusd.radlog(radiusd.L_INFO, '*** radlog call in authorize ***')
  return radiusd.RLM_MODULE_OK


def preacct(p):
  return radiusd.RLM_MODULE_OK


def accounting(p):
  radiusd.radlog(radiusd.L_INFO, '*** radlog call in accounting (0) ***')
  return radiusd.RLM_MODULE_OK


def pre_proxy(p):
  return radiusd.RLM_MODULE_OK


def post_proxy(p):
  return radiusd.RLM_MODULE_OK


def post_auth(p):

  # This is true when using pass_all_vps_dict
  if type(p) is dict:
    pass

  else:
    pass

  # Dictionary representing changes we want to make to the different VPS
  update_dict = {
        "request": (("User-Password", ":=", "A new password"),),
        "reply": (("Reply-Message", "The module is doing its job"),
                  ("User-Name", "NewUserName")),
        "config": (("Cleartext-Password", "A new password"),),
  }

  return radiusd.RLM_MODULE_OK, update_dict
  # Alternatively, you could use the legacy 3-tuple output
  # (only reply and config can be updated)
  # return radiusd.RLM_MODULE_OK, update_dict["reply"], update_dict["config"]


def recv_coa(p):
  return radiusd.RLM_MODULE_OK


def send_coa(p):
  return radiusd.RLM_MODULE_OK


def detach(p):
  return radiusd.RLM_MODULE_OK

